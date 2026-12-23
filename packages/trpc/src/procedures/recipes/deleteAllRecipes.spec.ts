import { prisma } from "@recipesage/prisma";
import { recipeFactory } from "@recipesage/util/server/general";
import {
  test,
  createImage,
  createRecipeWithImage,
  createLegacyRecipe,
  linkRecipesBothWays,
  getRecipeIdsWithChangedSyncUpdatedAt,
  expectLegacyUpdatedAt,
} from "../../testutils";

const { addBulkMock } = vi.hoisted(() => ({
  addBulkMock: vi.fn(),
}));

vi.mock("bullmq", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  Queue: class {
    addBulk = addBulkMock;
    on = vi.fn();
  },
}));

describe("deleteAllRecipes", () => {
  beforeEach(() => {
    addBulkMock.mockReset();
    addBulkMock.mockResolvedValue([]);
  });

  describe("success", () => {
    test("deletes the caller's recipes", async ({ trpc, user }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });

      await trpc.recipes.deleteAllRecipes();

      const deleted = await prisma.recipe.findUnique({
        where: { id: recipe.id },
      });
      expect(deleted).toBeNull();
    });

    test("enqueues the caller's images for deletion", async ({
      trpc,
      user,
    }) => {
      const { image } = await createRecipeWithImage(user.id);

      await trpc.recipes.deleteAllRecipes();

      expect(addBulkMock).toHaveBeenCalledWith([
        expect.objectContaining({
          data: { imageIds: [image.id], imageOwnerUserId: user.id },
        }),
      ]);
    });

    test("enqueues a friend's photo on the caller's recipe under the friend", async ({
      trpc,
      user,
      user2,
    }) => {
      const image = await createImage(user2.id);
      await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          recipeImages: { create: { imageId: image.id, order: 0 } },
        },
      });

      await trpc.recipes.deleteAllRecipes();

      expect(addBulkMock).toHaveBeenCalledWith([
        expect.objectContaining({
          data: { imageIds: [image.id], imageOwnerUserId: user2.id },
        }),
      ]);
    });

    test("does not enqueue images that are still in use", async ({
      trpc,
      user,
    }) => {
      const { image } = await createRecipeWithImage(user.id);
      const profileImage = await prisma.image.create({
        data: {
          userId: user.id,
          location: "https://example.com/image.jpg",
          key: "profile-image-key",
          json: {},
        },
      });
      await prisma.userProfileImage.create({
        data: { userId: user.id, imageId: profileImage.id, order: 0 },
      });

      await trpc.recipes.deleteAllRecipes();

      expect(addBulkMock).toHaveBeenCalledWith([
        expect.objectContaining({
          data: { imageIds: [image.id], imageOwnerUserId: user.id },
        }),
      ]);
    });

    test("updates syncUpdatedAt of a friend's linked recipes when all recipes are deleted", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const friendRecipe = await createLegacyRecipe(user2.id);
      await linkRecipesBothWays(recipe.id, friendRecipe.id);

      await trpc.recipes.deleteAllRecipes();

      expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc2)).toEqual([
        friendRecipe.id,
      ]);
      await expectLegacyUpdatedAt(friendRecipe.id);
    });
  });

  describe("error", () => {
    test("keeps the recipes when the image deletion cannot be enqueued", async ({
      trpc,
      user,
    }) => {
      const { recipe } = await createRecipeWithImage(user.id);
      addBulkMock.mockRejectedValue(new Error("Connection is closed"));

      await expect(trpc.recipes.deleteAllRecipes()).rejects.toThrow();

      expect(
        (await prisma.recipe.findUnique({ where: { id: recipe.id } }))?.id,
      ).toEqual(recipe.id);
    });
  });
});
