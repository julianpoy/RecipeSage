import type { RecipeSummary } from "@recipesage/prisma";
import { getSharedRecipeIds } from "./getSharedRecipeIds";
import { personalizeRecipeSummaries } from "./personalizeRecipeSummaries";

export const personalizeSharedRecipeSummaries = async (
  recipes: RecipeSummary[],
  userId: string,
): Promise<RecipeSummary[]> => {
  const sharedRecipeIds = await getSharedRecipeIds(
    userId,
    recipes
      .filter((recipe) => recipe.userId !== userId)
      .map((recipe) => recipe.id),
  );
  if (!sharedRecipeIds.size) return recipes;

  const personalizedRecipes = await personalizeRecipeSummaries(
    recipes.filter((recipe) => sharedRecipeIds.has(recipe.id)),
    userId,
  );
  const personalizedRecipesById = new Map(
    personalizedRecipes.map((recipe) => [recipe.id, recipe]),
  );

  return recipes.map(
    (recipe) => personalizedRecipesById.get(recipe.id) ?? recipe,
  );
};
