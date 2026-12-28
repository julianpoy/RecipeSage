import { prisma } from "@recipesage/prisma";
import {
  recipeFactory,
  recipeVersionFactory,
} from "@recipesage/util/server/general";
import { test, createImage } from "../../testutils";

describe("getRecipeVersion", () => {
  describe("success", () => {
    test("returns the version with its images", async ({ trpc, user }) => {
      const image = await createImage(user.id);
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });
      const version = await prisma.recipeVersion.create({
        data: {
          ...recipeVersionFactory(recipe.id),
          recipeVersionImages: { create: { imageId: image.id, order: 0 } },
        },
      });

      const response = await trpc.recipes.getRecipeVersion({ id: version.id });

      expect(response.title).toEqual(version.title);
      expect(response.recipeId).toEqual(recipe.id);
      expect(
        response.recipeVersionImages.map(
          (versionImage) => versionImage.imageId,
        ),
      ).toEqual([image.id]);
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
        trpc.recipes.getRecipeVersion({ id: version.id }),
      ).rejects.toThrow("You can only see past versions");
    });
  });
});
