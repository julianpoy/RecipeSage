import { prisma } from "@recipesage/prisma";
import {
  recipeFactory,
  recipeVersionFactory,
} from "@recipesage/util/server/general";
import {
  test,
  createImage,
  createLegacyRecipe,
  createRecipeWithImage,
  getRecipeIdsWithChangedSyncUpdatedAt,
  linkRecipesBothWays,
} from "../../testutils";

describe("restoreRecipeVersion", () => {
  describe("success", () => {
    test("restores content and images and keeps the replaced recipe as a version", async ({
      trpc,
      user,
    }) => {
      const { image: currentImage, recipe } = await createRecipeWithImage(
        user.id,
      );
      const versionImage = await createImage(user.id);
      const version = await prisma.recipeVersion.create({
        data: {
          ...recipeVersionFactory(recipe.id),
          nutritionCalories: 250,
          recipeVersionImages: {
            create: { imageId: versionImage.id, order: 0 },
          },
        },
      });

      await trpc.recipes.restoreRecipeVersion({ id: version.id });

      const restored = await trpc.recipes.getRecipe({ id: recipe.id });
      expect(restored.title).toEqual(version.title);
      expect(restored.ingredients).toEqual(version.ingredients);
      expect(restored.nutritionCalories).toEqual(250);
      expect(restored.recipeImages.map(({ imageId }) => imageId)).toEqual([
        versionImage.id,
      ]);

      const versions = await trpc.recipes.getRecipeVersions({
        recipeId: recipe.id,
      });
      expect(versions.length).toEqual(2);
      const undoVersion = await trpc.recipes.getRecipeVersion({
        id: versions[0].id,
      });
      expect(undoVersion.title).toEqual(recipe.title);
      expect(
        undoVersion.recipeVersionImages.map(({ imageId }) => imageId),
      ).toEqual([currentImage.id]);
    });

    test("leaves the rating and folder as they are", async ({ trpc, user }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          recipePersonalDetails: { create: { userId: user.id, rating: 4 } },
          folder: "main",
        },
      });
      const version = await prisma.recipeVersion.create({
        data: recipeVersionFactory(recipe.id),
      });

      await trpc.recipes.restoreRecipeVersion({ id: version.id });

      const restored = await trpc.recipes.getRecipe({ id: recipe.id });
      expect(restored.rating).toEqual(4);
      expect(restored.folder).toEqual("main");
    });

    test("marks the recipe and its linked recipes for sync", async ({
      trpc,
      user,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const linkedRecipe = await createLegacyRecipe(user.id);
      await createLegacyRecipe(user.id);
      await linkRecipesBothWays(recipe.id, linkedRecipe.id);
      const version = await prisma.recipeVersion.create({
        data: recipeVersionFactory(recipe.id),
      });

      await trpc.recipes.restoreRecipeVersion({ id: version.id });

      expect(await getRecipeIdsWithChangedSyncUpdatedAt(trpc)).toEqual(
        [recipe.id, linkedRecipe.id].sort(),
      );
    });
  });

  describe("error", () => {
    test("throws for a version that belongs to another user", async ({
      trpc,
      user2,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user2.id),
      });
      const version = await prisma.recipeVersion.create({
        data: recipeVersionFactory(recipe.id),
      });

      await expect(
        trpc.recipes.restoreRecipeVersion({ id: version.id }),
      ).rejects.toThrow("You can only restore past versions");
    });
  });
});
