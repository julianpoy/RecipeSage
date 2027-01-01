import { prisma } from "@recipesage/prisma";
import {
  recipeFactory,
  recipeVersionFactory,
} from "@recipesage/util/server/general";
import { test, createActiveSubscription } from "../../testutils";

describe("getRecipeVersions", () => {
  describe("success", () => {
    test("lists versions newest first with the sections that each edit changed", async ({
      trpc,
      user,
    }) => {
      await createActiveSubscription(user.id);
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });

      await trpc.recipes.updateRecipe({ id: recipe.id, title: "second" });
      await trpc.recipes.updateRecipe({
        id: recipe.id,
        ingredients: "third",
        notes: "third",
      });

      const versions = await trpc.recipes.getRecipeVersions({
        recipeId: recipe.id,
      });

      expect(versions.map(({ changedSections }) => changedSections)).toEqual([
        ["INGREDIENTS", "NOTES"],
        ["TITLE"],
      ]);
    });

    test("returns no versions for a recipe that was never edited", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });

      const versions = await trpc.recipes.getRecipeVersions({
        recipeId: recipe.id,
      });

      expect(versions).toEqual([]);
    });

    test("lists versions after the contribution has ended", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user.id),
      });
      const version = await prisma.recipeVersion.create({
        data: recipeVersionFactory(recipe.id),
      });

      const versions = await trpc.recipes.getRecipeVersions({
        recipeId: recipe.id,
      });

      expect(versions.map(({ id }) => id)).toEqual([version.id]);
    });
  });

  describe("error", () => {
    test("throws for a recipe that belongs to another user", async ({
      trpc,
      user2,
    }) => {
      const recipe = await prisma.recipe.create({
        data: recipeFactory(user2.id),
      });

      await expect(
        trpc.recipes.getRecipeVersions({ recipeId: recipe.id }),
      ).rejects.toThrow("You can only see past versions");
    });
  });
});
