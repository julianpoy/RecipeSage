import { prisma } from "@recipesage/prisma";
import {
  recipeFactory,
  recipeVersionFactory,
} from "@recipesage/util/server/general";
import {
  test,
  createImage,
  createMealPlanItem,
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

describe("deleteRecipe", () => {
  beforeEach(() => {
    addBulkMock.mockReset();
    addBulkMock.mockResolvedValue([]);
  });

  describe("success", () => {
    test("deletes a recipe", async ({ trpc, user }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          folder: "inbox",
        },
      });

      await trpc.recipes.deleteRecipe({
        id: recipe.id,
      });

      const deletedRecipe = await prisma.recipe.findUnique({
        where: { id: recipe.id },
      });
      expect(deletedRecipe).toEqual(null);
    });

    test("enqueues the images of the recipe's versions for deletion", async ({
      trpc,
      user,
    }) => {
      const image = await createImage(user.id);
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });
      await prisma.recipeVersion.create({
        data: {
          ...recipeVersionFactory(recipe.id),
          recipeVersionImages: { create: { imageId: image.id, order: 0 } },
        },
      });

      await trpc.recipes.deleteRecipe({ id: recipe.id });

      expect(addBulkMock).toHaveBeenCalledWith([
        expect.objectContaining({
          data: { imageIds: [image.id], imageOwnerUserId: user.id },
        }),
      ]);
    });

    test("enqueues the recipe's images for deletion", async ({
      trpc,
      user,
    }) => {
      const { image, recipe } = await createRecipeWithImage(user.id);

      await trpc.recipes.deleteRecipe({ id: recipe.id });

      expect(addBulkMock).toHaveBeenCalledWith([
        expect.objectContaining({
          data: { imageIds: [image.id], imageOwnerUserId: user.id },
        }),
      ]);
    });

    test("updates syncUpdatedAt of linked recipes when a recipe is deleted", async ({
      trpc,
      user,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const linkedRecipe = await createLegacyRecipe(user.id);
      await createLegacyRecipe(user.id);
      await linkRecipesBothWays(recipe.id, linkedRecipe.id);

      await trpc.recipes.deleteRecipe({ id: recipe.id });

      expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc)).toEqual([
        linkedRecipe.id,
      ]);
      await expectLegacyUpdatedAt(linkedRecipe.id);
    });

    test("keeps the meal plan and shopping list items of everybody as text", async ({
      trpc,
      user,
      user2,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });
      for (const userId of [user.id, user2.id]) {
        await createMealPlanItem(userId, recipe.id);
        await prisma.shoppingList.create({
          data: {
            title: "list",
            userId,
            items: {
              create: {
                userId,
                title: "Carrots",
                recipeId: recipe.id,
                completed: false,
              },
            },
          },
        });
      }

      await trpc.recipes.deleteRecipe({ id: recipe.id });

      const where = { userId: { in: [user.id, user2.id] } };
      const items = [
        ...(await prisma.mealPlanItem.findMany({ where })),
        ...(await prisma.shoppingListItem.findMany({ where })),
      ];
      expect(items.map(({ title, recipeId }) => [title, recipeId])).toEqual([
        ["Tuesday dinner", null],
        ["Tuesday dinner", null],
        ["Carrots", null],
        ["Carrots", null],
      ]);
    });
  });

  describe("error", () => {
    test("keeps the recipe when the image deletion cannot be enqueued", async ({
      trpc,
      user,
    }) => {
      const { recipe } = await createRecipeWithImage(user.id);
      addBulkMock.mockRejectedValue(new Error("Connection is closed"));

      await expect(
        trpc.recipes.deleteRecipe({ id: recipe.id }),
      ).rejects.toThrow();

      expect(
        (await prisma.recipe.findUnique({ where: { id: recipe.id } }))?.id,
      ).toEqual(recipe.id);
    });

    test("throws when the recipe does not exist", async ({ trpc }) => {
      await expect(
        trpc.recipes.deleteRecipe({
          id: "00000000-0c70-4718-aacc-05add19096b5",
        }),
      ).rejects.toThrow("Recipe not found");
    });

    test("throws when the recipe belongs to another user", async ({
      trpc,
      user2,
    }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user2.id),
          folder: "inbox",
        },
      });

      await expect(
        trpc.recipes.deleteRecipe({
          id: recipe.id,
        }),
      ).rejects.toThrow("Recipe not found");
    });
  });
});
