import { prisma } from "@recipesage/prisma";
import { recipeFactory } from "@recipesage/util/server/general";
import {
  test,
  legacyRecipeDate,
  createLegacyRecipe,
  linkRecipesBothWays,
  getRecipeIdsWithChangedSyncUpdatedAt,
  expectLegacyUpdatedAt,
} from "../../testutils";

describe("updateRecipe", () => {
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
      expect(updatedRecipe.lastMadeAt).toEqual(new Date("2026-11-27"));
      expect(updatedRecipe).toEqual({
        ...recipe,
        lastMadeAt: updatedRecipe.lastMadeAt,
        updatedAt: updatedRecipe.updatedAt,
        syncUpdatedAt: updatedRecipe.syncUpdatedAt,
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
          lastMadeAt: new Date("2026-11-27"),
        },
      });

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        title: "marmalade",
      });

      const updatedRecipe = await prisma.recipe.findUniqueOrThrow({
        where: { id: recipe.id },
      });
      expect(updatedRecipe.lastMadeAt).toEqual(new Date("2026-11-27"));
    });

    test("clears lastMadeAt when set to null", async ({ trpc, user }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          lastMadeAt: new Date("2026-11-27"),
        },
      });

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        lastMadeAt: null,
      });

      const updatedRecipe = await prisma.recipe.findUniqueOrThrow({
        where: { id: recipe.id },
      });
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
