import { prisma } from "@recipesage/prisma";
import {
  recipeFactory,
  discoverRecipeFactory,
} from "@recipesage/util/server/general";
import { test, anonymousTrpc } from "../../testutils";

describe("getPublishedDiscoverRecipe", () => {
  describe("success", () => {
    test("returns the live discover recipe for a source recipe", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });
      const discoverRecipe = await prisma.discoverRecipe.create({
        data: {
          ...discoverRecipeFactory(user.id),
          sourceRecipeId: recipe.id,
        },
      });

      const response = await trpc.discover.getPublishedDiscoverRecipe({
        recipeId: recipe.id,
      });
      expect(response.id).toEqual(discoverRecipe.id);
    });

    test("returns null when the discover recipe was unpublished", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });
      await prisma.discoverRecipe.create({
        data: {
          ...discoverRecipeFactory(user.id),
          sourceRecipeId: recipe.id,
          deletedAt: new Date(),
        },
      });

      const response = await trpc.discover.getPublishedDiscoverRecipe({
        recipeId: recipe.id,
      });
      expect(response.id).toBeNull();
    });

    test("does not return another user's discover recipe", async ({
      trpc,
      user2,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user2.id),
      });
      await prisma.discoverRecipe.create({
        data: {
          ...discoverRecipeFactory(user2.id),
          sourceRecipeId: recipe.id,
        },
      });

      const response = await trpc.discover.getPublishedDiscoverRecipe({
        recipeId: recipe.id,
      });
      expect(response.id).toBeNull();
    });
  });

  describe("error", () => {
    test("requires authentication", async ({ user }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });

      await expect(
        anonymousTrpc.discover.getPublishedDiscoverRecipe({
          recipeId: recipe.id,
        }),
      ).rejects.toThrow("Must be logged in");
    });
  });
});
