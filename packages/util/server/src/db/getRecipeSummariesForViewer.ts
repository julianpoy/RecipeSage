import type { RecipeAccessLevel, RecipeSummary } from "@recipesage/prisma";
import { getPubliclyVisibleRecipeIds } from "./getPubliclyVisibleRecipeIds";
import { getRecipeAccessLevelsById } from "./getRecipeAccessLevelsById";
import { personalizeRecipeSummaries } from "./personalizeRecipeSummaries";

const NO_PERSONAL_DATA = {
  rating: null,
  lastMadeAt: null,
  recipeLabels: [],
};

export const getRecipeSummariesForViewer = async (
  recipes: RecipeSummary[],
  viewerUserId: string | undefined,
): Promise<(RecipeSummary & { accessLevel: RecipeAccessLevel })[]> => {
  const accessLevelsById = viewerUserId
    ? await getRecipeAccessLevelsById(
        viewerUserId,
        recipes.map((recipe) => recipe.id),
      )
    : new Map<string, RecipeAccessLevel>();

  const personalizedRecipes = viewerUserId
    ? await personalizeRecipeSummaries(
        recipes.filter((recipe) => accessLevelsById.has(recipe.id)),
        viewerUserId,
      )
    : [];
  const personalizedRecipesById = new Map(
    personalizedRecipes.map((recipe) => [recipe.id, recipe]),
  );

  const publiclyVisibleRecipeIds = await getPubliclyVisibleRecipeIds(
    recipes.filter((recipe) => !accessLevelsById.has(recipe.id)),
  );

  return recipes.map((recipe) => ({
    ...recipe,
    ...(publiclyVisibleRecipeIds.has(recipe.id)
      ? {}
      : (personalizedRecipesById.get(recipe.id) ?? NO_PERSONAL_DATA)),
    recipeLinks: recipe.recipeLinks.map((recipeLink) => ({
      ...recipeLink,
      linkedRecipe:
        recipeLink.linkedRecipe.userId === viewerUserId
          ? recipeLink.linkedRecipe
          : { ...recipeLink.linkedRecipe, ...NO_PERSONAL_DATA },
    })),
    accessLevel: accessLevelsById.get(recipe.id) ?? "none",
  }));
};
