import type { RecipeShareTargetColumns } from "./RecipeShareTargetColumns";

export const getRecipeShareTargetKey = (target: RecipeShareTargetColumns) =>
  target.recipeId ?? target.labelId ?? target.type;
