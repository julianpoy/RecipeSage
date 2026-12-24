import { prisma } from "@recipesage/prisma";
import {
  createLegacyRecipe,
  legacyRecipeDate,
  linkRecipesBothWays,
  test,
} from "../../testutils";

describe("updateRecipeV2", () => {
  describe("success", () => {
    test("changes personal details without expected values", async ({
      trpc,
      user,
    }) => {
      const recipe = await createLegacyRecipe(user.id);

      await trpc.recipes.updateRecipeV2({
        id: recipe.id,
        rating: 2,
        lastMadeAt: "2026-05-05",
        labelIds: [],
      });

      expect(await trpc.recipes.getRecipe({ id: recipe.id })).toMatchObject({
        rating: 2,
        lastMadeAt: "2026-05-05",
      });
    });
  });

  describe("error", () => {
    test("rejects changed links when the links were changed since the recipe was loaded", async ({
      trpc,
      user,
    }) => {
      const [recipe, linkedMeanwhile, added] = [
        await createLegacyRecipe(user.id),
        await createLegacyRecipe(user.id),
        await createLegacyRecipe(user.id),
      ];
      await linkRecipesBothWays(recipe.id, linkedMeanwhile.id);
      const expectedUpdatedAt = legacyRecipeDate.toISOString();

      await expect(
        trpc.recipes.updateRecipeV2({
          id: recipe.id,
          linkedRecipeIds: [added.id],
          expectedUpdatedAt,
          expectedLinkedRecipeIds: [],
        }),
      ).rejects.toThrow("Someone else changed this recipe");
      await trpc.recipes.updateRecipeV2({
        id: recipe.id,
        linkedRecipeIds: [linkedMeanwhile.id, added.id],
        expectedUpdatedAt,
        expectedLinkedRecipeIds: [linkedMeanwhile.id],
      });

      expect(
        await prisma.recipeLink.count({ where: { recipeId: recipe.id } }),
      ).toEqual(2);
    });

    test("throws when the content is changed without expected values", async ({
      trpc,
      user,
    }) => {
      const recipe = await createLegacyRecipe(user.id);
      const linkedRecipe = await createLegacyRecipe(user.id);

      await expect(
        trpc.recipes.updateRecipeV2({ id: recipe.id, title: "Changed" }),
      ).rejects.toThrow("expectedUpdatedAt is required");
      await expect(
        trpc.recipes.updateRecipeV2({
          id: recipe.id,
          linkedRecipeIds: [linkedRecipe.id],
          expectedUpdatedAt: legacyRecipeDate.toISOString(),
        }),
      ).rejects.toThrow("expectedLinkedRecipeIds is required");
      expect(
        await prisma.recipe.findUniqueOrThrow({ where: { id: recipe.id } }),
      ).toMatchObject({ title: recipe.title });
    });
  });
});
