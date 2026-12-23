import type { RecipeShareSummary } from "@recipesage/prisma";
import { RouteMap } from "../services/util.service";

export const getRecipeSharePath = (recipeShare: RecipeShareSummary) => {
  if (recipeShare.recipe) {
    return RouteMap.RecipePage.getPath(recipeShare.recipe.id);
  }

  return RouteMap.HomePage.getPath("main", {
    userId: recipeShare.ownerUser.id,
    selectedLabels: recipeShare.label ? [recipeShare.label.title] : undefined,
  });
};
