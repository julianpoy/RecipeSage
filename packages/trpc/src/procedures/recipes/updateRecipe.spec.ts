import { prisma } from "@recipesage/prisma";
import {
  recipeFactory,
  recipeVersionFactory,
} from "@recipesage/util/server/general";
import {
  lockRecipes,
  MAX_VERSIONS_PER_RECIPE,
} from "@recipesage/util/server/db";
import {
  test,
  legacyRecipeDate,
  createActiveSubscription,
  createImage,
  createRecipeWithImage,
  createFriendship,
  createLegacyRecipe,
  linkRecipesBothWays,
  getRecipeIdsWithChangedSyncUpdatedAt,
  expectLegacyUpdatedAt,
  shareWithFriend,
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

describe("updateRecipe", () => {
  beforeEach(() => {
    addBulkMock.mockReset();
    addBulkMock.mockResolvedValue([]);
  });

  describe("success", () => {
    test("updates the recipe's title", async ({ trpc, user }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          title: "Mexican chicken",
        },
      });

      await trpc.recipes.updateRecipe({
        ...recipeFactory(user.id),
        title: "marmalade",
        id: recipe.id,
        labelIds: [],
        imageIds: [],
        folder: "main",
      });

      const updatedRecipe = await prisma.recipe.findUnique({
        where: { id: recipe.id },
      });
      expect(updatedRecipe?.title).toEqual("marmalade");
    });

    test("clears a populated nutrition field when set to null", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          nutritionCalories: 250,
        },
      });

      await trpc.recipes.updateRecipe({
        ...recipeFactory(user.id),
        id: recipe.id,
        labelIds: [],
        imageIds: [],
        folder: "main",
        nutritionCalories: null,
      });

      const updatedRecipe = await prisma.recipe.findUnique({
        where: { id: recipe.id },
      });
      expect(updatedRecipe?.nutritionCalories).toBeNull();
    });

    test("attaches an image to the recipe", async ({ trpc, user }) => {
      const image = await prisma.image.create({
        data: {
          location: "somehosting.com/1",
          userId: user.id,
          key: "someKey",
          json: {},
        },
      });
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
        },
      });

      await trpc.recipes.updateRecipe({
        ...recipeFactory(user.id),
        id: recipe.id,
        labelIds: [],
        imageIds: [image.id],
        folder: "main",
      });

      const recipeImage = await prisma.recipeImage.findFirst({
        where: { recipeId: recipe.id },
      });
      expect(recipeImage?.imageId).toEqual(image.id);
    });

    test("updates only the provided fields", async ({ trpc, user }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          nutritionCalories: 250,
        },
      });

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        lastMadeAt: "2026-11-27",
      });

      const updatedRecipe = await prisma.recipe.findUniqueOrThrow({
        where: { id: recipe.id },
      });
      expect(updatedRecipe).toEqual({
        ...recipe,
        updatedAt: updatedRecipe.updatedAt,
        syncUpdatedAt: updatedRecipe.syncUpdatedAt,
      });
      expect(await trpc.recipes.getRecipe({ id: recipe.id })).toMatchObject({
        lastMadeAt: "2026-11-27",
      });
    });

    test("keeps labels and images when their ids are omitted", async ({
      trpc,
      user,
    }) => {
      const label = await prisma.label.create({
        data: {
          title: "salads",
          userId: user.id,
          labelGroupId: null,
        },
      });
      const image = await prisma.image.create({
        data: {
          location: "somehosting.com/1",
          userId: user.id,
          key: "someKey",
          json: {},
        },
      });
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          recipeLabels: {
            createMany: {
              data: [{ labelId: label.id }],
            },
          },
          recipeImages: {
            createMany: {
              data: [{ imageId: image.id, order: 0 }],
            },
          },
        },
      });

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        folder: "inbox",
      });

      const updatedRecipe = await prisma.recipe.findUniqueOrThrow({
        where: { id: recipe.id },
        include: {
          recipeLabels: true,
          recipeImages: true,
        },
      });
      expect(updatedRecipe.folder).toEqual("inbox");
      expect(
        updatedRecipe.recipeLabels.map((recipeLabel) => recipeLabel.labelId),
      ).toEqual([label.id]);
      expect(
        updatedRecipe.recipeImages.map((recipeImage) => recipeImage.imageId),
      ).toEqual([image.id]);
    });

    test("removes labels and images when their ids are empty", async ({
      trpc,
      user,
    }) => {
      const label = await prisma.label.create({
        data: {
          title: "salads",
          userId: user.id,
          labelGroupId: null,
        },
      });
      const image = await prisma.image.create({
        data: {
          location: "somehosting.com/1",
          userId: user.id,
          key: "someKey",
          json: {},
        },
      });
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          recipeLabels: {
            createMany: {
              data: [{ labelId: label.id }],
            },
          },
          recipeImages: {
            createMany: {
              data: [{ imageId: image.id, order: 0 }],
            },
          },
        },
      });

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        labelIds: [],
        imageIds: [],
      });

      const updatedRecipe = await prisma.recipe.findUniqueOrThrow({
        where: { id: recipe.id },
        include: {
          recipeLabels: true,
          recipeImages: true,
        },
      });
      expect(updatedRecipe.recipeLabels).toEqual([]);
      expect(updatedRecipe.recipeImages).toEqual([]);
    });

    test("keeps lastMadeAt when omitted", async ({ trpc, user }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          recipePersonalDetails: {
            create: { userId: user.id, lastMadeAt: new Date("2026-11-27") },
          },
        },
      });

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        title: "marmalade",
      });

      const updatedRecipe = await trpc.recipes.getRecipe({ id: recipe.id });
      expect(updatedRecipe.lastMadeAt).toEqual("2026-11-27");
    });

    test("clears lastMadeAt when set to null", async ({ trpc, user }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          recipePersonalDetails: {
            create: { userId: user.id, lastMadeAt: new Date("2026-11-27") },
          },
        },
      });

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        lastMadeAt: null,
      });

      const updatedRecipe = await trpc.recipes.getRecipe({ id: recipe.id });
      expect(updatedRecipe.lastMadeAt).toBeNull();
    });

    test("updates syncUpdatedAt of a recipe and its linked recipes when it is updated", async ({
      trpc,
      user,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const linkedRecipe = await createLegacyRecipe(user.id);
      await createLegacyRecipe(user.id);
      await linkRecipesBothWays(recipe.id, linkedRecipe.id);

      await trpc.recipes.updateRecipe({ id: recipe.id, title: "renamed" });

      expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc)).toEqual(
        [recipe.id, linkedRecipe.id].sort(),
      );
      await expectLegacyUpdatedAt(linkedRecipe.id);
      const updatedRecipe = await prisma.recipe.findUniqueOrThrow({
        where: { id: recipe.id },
      });
      expect(updatedRecipe.updatedAt.getTime()).toBeGreaterThan(
        legacyRecipeDate.getTime(),
      );
    });

    test("keeps a friend's edit when the owner marks the recipe as made today", async ({
      trpc,
      trpc2,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const today = new Date().toISOString().slice(0, 10);
      const saveAsOwner = (title: string, lastMadeAt: string) =>
        trpc.recipes.updateRecipe({
          id: recipe.id,
          title,
          ingredients: recipe.ingredients,
          folder: "main",
          lastMadeAt,
        });

      await saveAsOwner("Changed by the owner", today);
      expect(await trpc.recipes.getRecipe({ id: recipe.id })).toMatchObject({
        title: "Changed by the owner",
        lastMadeAt: today,
      });

      await shareWithFriend({
        ownerUserId: user.id,
        recipientUserId: user2.id,
        canEdit: true,
      });
      await trpc2.recipes.updateRecipe({
        id: recipe.id,
        title: "Changed by a friend",
        lastMadeAt: "2026-06-06",
        linkedRecipeIds: [],
      });
      await saveAsOwner("Changed by the owner", today);

      expect(await trpc.recipes.getRecipe({ id: recipe.id })).toMatchObject({
        title: "Changed by a friend",
        lastMadeAt: today,
      });
      expect(await trpc2.recipes.getRecipe({ id: recipe.id })).toMatchObject({
        lastMadeAt: "2026-06-06",
      });

      await saveAsOwner("Changed on another day", "2026-01-01");
      expect(await trpc.recipes.getRecipe({ id: recipe.id })).toMatchObject({
        title: "Changed on another day",
        lastMadeAt: "2026-01-01",
      });
    });

    test("shows the link on the other recipe only when the caller can edit it", async ({
      trpc,
      user,
      user2,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const [viewable, editable] = [
        await createLegacyRecipe(user2.id),
        await createLegacyRecipe(user2.id),
      ];
      await createFriendship(user.id, user2.id);
      await prisma.recipeShare.createMany({
        data: [viewable, editable].map(({ id }) => ({
          ownerUserId: user2.id,
          recipientUserId: user.id,
          type: "RECIPE",
          recipeId: id,
          canEdit: id === editable.id,
        })),
      });

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        linkedRecipeIds: [viewable.id, editable.id],
      });

      const links = await prisma.recipeLink.findMany({
        where: { linkedRecipeId: recipe.id },
      });
      expect(links.map((link) => link.recipeId)).toEqual([editable.id]);
    });

    test("updates syncUpdatedAt of recipes that are linked and unlinked", async ({
      trpc,
      user,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const unlinkedRecipe = await createLegacyRecipe(user.id);
      const linkedRecipe = await createLegacyRecipe(user.id);
      await linkRecipesBothWays(recipe.id, unlinkedRecipe.id);

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        linkedRecipeIds: [linkedRecipe.id],
      });

      expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc)).toEqual(
        [recipe.id, unlinkedRecipe.id, linkedRecipe.id].sort(),
      );
    });

    test("removes a link that another update added while this update waited", async ({
      trpc,
      user,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const linkedRecipe = await createLegacyRecipe(user.id);

      const { waitingUpdate } = await prisma.$transaction(async (tx) => {
        await lockRecipes({ id: recipe.id }, tx);
        const waitingUpdate = trpc.recipes.updateRecipe({
          id: recipe.id,
          linkedRecipeIds: [],
        });
        await new Promise((resolve) => setTimeout(resolve, 500));
        await tx.recipeLink.createMany({
          data: [
            { recipeId: recipe.id, linkedRecipeId: linkedRecipe.id },
            { recipeId: linkedRecipe.id, linkedRecipeId: recipe.id },
          ],
        });
        return { waitingUpdate };
      });
      await waitingUpdate;

      const links = await prisma.recipeLink.count({
        where: { recipeId: { in: [recipe.id, linkedRecipe.id] } },
      });
      expect(links).toEqual(0);
    });
  });

  describe("removed images", () => {
    test("enqueues a removed image for deletion", async ({ trpc, user }) => {
      const { image, recipe } = await createRecipeWithImage(user.id);

      await trpc.recipes.updateRecipe({ id: recipe.id, imageIds: [] });

      expect(addBulkMock).toHaveBeenCalledWith([
        expect.objectContaining({
          data: { imageIds: [image.id], imageOwnerUserId: user.id },
        }),
      ]);
    });

    test("enqueues a removed image under the user who owns the image", async ({
      trpc,
      user,
      user2,
    }) => {
      const image = await createImage(user2.id);
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          recipeImages: { create: { imageId: image.id, order: 0 } },
        },
      });

      await trpc.recipes.updateRecipe({ id: recipe.id, imageIds: [] });

      expect(addBulkMock).toHaveBeenCalledWith([
        expect.objectContaining({
          data: { imageIds: [image.id], imageOwnerUserId: user2.id },
        }),
      ]);
    });

    test("enqueues an image that another update added while this update waited", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });
      const image = await createImage(user.id);

      const { waitingUpdate } = await prisma.$transaction(async (tx) => {
        await lockRecipes({ id: recipe.id }, tx);
        const waitingUpdate = trpc.recipes.updateRecipe({
          id: recipe.id,
          imageIds: [],
        });
        await new Promise((resolve) => setTimeout(resolve, 500));
        await tx.recipeImage.create({
          data: { recipeId: recipe.id, imageId: image.id, order: 0 },
        });
        return { waitingUpdate };
      });
      await waitingUpdate;

      expect(addBulkMock).toHaveBeenCalledWith([
        expect.objectContaining({
          data: { imageIds: [image.id], imageOwnerUserId: user.id },
        }),
      ]);
    });

    test("does not enqueue an image that a version still uses", async ({
      trpc,
      user,
    }) => {
      await createActiveSubscription(user.id);
      const { recipe } = await createRecipeWithImage(user.id);

      await trpc.recipes.updateRecipe({ id: recipe.id, imageIds: [] });

      expect(addBulkMock).not.toHaveBeenCalled();
    });

    test("still saves the recipe when the queue is unavailable", async ({
      trpc,
      user,
    }) => {
      addBulkMock.mockRejectedValue(new Error("Queue unavailable"));
      const { recipe } = await createRecipeWithImage(user.id);

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        title: "changed",
        imageIds: [],
      });

      const updatedRecipe = await prisma.recipe.findUniqueOrThrow({
        where: { id: recipe.id },
      });
      expect(updatedRecipe.title).toEqual("changed");
    });
  });

  describe("versions", () => {
    test("keeps the previous content and images for a contributor", async ({
      trpc,
      user,
    }) => {
      await createActiveSubscription(user.id);
      const { image, recipe } = await createRecipeWithImage(user.id);
      const newImage = await createImage(user.id);

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        title: "changed",
        imageIds: [newImage.id],
      });

      const versions = await prisma.recipeVersion.findMany({
        where: { recipeId: recipe.id },
        include: { recipeVersionImages: true },
      });
      expect(versions.length).toEqual(1);
      expect(versions[0].title).toEqual(recipe.title);
      expect(versions[0].changedByUserId).toEqual(user.id);
      expect(versions[0].ingredients).toEqual(recipe.ingredients);
      expect(versions[0].changedSections).toEqual(["TITLE", "IMAGES"]);
      expect(
        versions[0].recipeVersionImages.map(({ imageId }) => imageId),
      ).toEqual([image.id]);
    });

    test("does not keep a version when only organizational fields change", async ({
      trpc,
      user,
    }) => {
      await createActiveSubscription(user.id);
      const { image, recipe } = await createRecipeWithImage(user.id);

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        title: recipe.title,
        imageIds: [image.id],
        rating: 1,
        folder: "inbox",
        labelIds: [],
        lastMadeAt: "2026-11-27",
      });

      expect(
        await prisma.recipeVersion.count({ where: { recipeId: recipe.id } }),
      ).toEqual(0);
    });

    test("does not keep a version for a user who is not a contributor", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });

      await trpc.recipes.updateRecipe({ id: recipe.id, title: "changed" });

      expect(
        await prisma.recipeVersion.count({ where: { recipeId: recipe.id } }),
      ).toEqual(0);
    });

    test("removes the oldest version when a recipe has too many", async ({
      trpc,
      user,
    }) => {
      await createActiveSubscription(user.id);
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });
      const now = Date.now();
      const versions = await prisma.recipeVersion.createManyAndReturn({
        data: Array.from({ length: MAX_VERSIONS_PER_RECIPE }, (_, idx) => ({
          ...recipeVersionFactory(recipe.id),
          replacedAt: new Date(now - (idx + 1) * 60000),
        })),
      });
      const oldestVersion = versions.reduce((oldest, version) =>
        version.replacedAt < oldest.replacedAt ? version : oldest,
      );

      await trpc.recipes.updateRecipe({ id: recipe.id, title: "changed" });

      const remaining = await prisma.recipeVersion.findMany({
        where: { recipeId: recipe.id },
      });
      expect(remaining.length).toEqual(MAX_VERSIONS_PER_RECIPE);
      expect(remaining.map(({ id }) => id)).not.toContain(oldestVersion.id);
      expect(remaining.map(({ title }) => title)).toContain(recipe.title);
    });
  });

  describe("error", () => {
    test("throws when no property to update is given", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
        },
      });

      await expect(
        trpc.recipes.updateRecipe({
          id: recipe.id,
        }),
      ).rejects.toThrow("You must specify at least one property to update");
    });

    test("throws when the recipe does not exist", async ({ trpc, user }) => {
      await expect(
        trpc.recipes.updateRecipe({
          ...recipeFactory(user.id),
          title: "marmalade",
          labelIds: [],
          imageIds: [],
          folder: "main",
          id: "00000000-0c70-4718-aacc-05add19096b5",
        }),
      ).rejects.toThrow("Recipe not found");
    });

    test("throws when the recipe belongs to another user", async ({
      trpc,
      user,
      user2,
    }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user2.id),
          title: "salad",
        },
      });

      await expect(
        trpc.recipes.updateRecipe({
          ...recipeFactory(user.id),
          title: "salad",
          labelIds: [],
          imageIds: [],
          folder: "main",
          id: recipe.id,
        }),
      ).rejects.toThrow("Recipe not found");
    });

    test("throws when a label id belongs to another user", async ({
      trpc,
      user,
      user2,
    }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
        },
      });
      const label = await prisma.label.create({
        data: {
          title: "salads",
          userId: user2.id,
          labelGroupId: null,
        },
      });

      await expect(
        trpc.recipes.updateRecipe({
          ...recipeFactory(user.id),
          title: "salads",
          labelIds: [label.id],
          imageIds: [],
          folder: "main",
          id: recipe.id,
        }),
      ).rejects.toThrow("You do not own one of the specified label ids");
    });
  });
});
