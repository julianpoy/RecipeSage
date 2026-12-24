import type { RecipeShareSummary } from "@recipesage/prisma";
import type { RecipeShareTarget } from "./RecipeShareTarget";

export const getRecipeShareTarget = ({
  recipe,
  label,
}: Pick<RecipeShareSummary, "recipe" | "label">): RecipeShareTarget => {
  if (recipe) return { type: "RECIPE", id: recipe.id, title: recipe.title };
  if (label) return { type: "LABEL", id: label.id, title: label.title };
  return { type: "ALL_RECIPES" };
};
