import type {
  LabelSummary,
  RecipeShareSummary,
  RecipeSummary,
} from "@recipesage/prisma";

import type { RouterOutputs } from "../../services/server-actions/actions-base";

interface RecipeSharesFilter {
  userId?: string;
  recipe?: RecipeSummary;
  label?: LabelSummary;
  type?: RecipeShareSummary["type"];
  direction?: "sharedByMe" | "sharedWithMe";
}

const includesRecipe = (
  recipeShare: RecipeShareSummary,
  recipe: RecipeSummary,
): boolean => {
  if (recipeShare.ownerUser.id !== recipe.userId) return false;

  switch (recipeShare.type) {
    case "ALL_RECIPES":
      return true;
    case "LABEL":
      return recipe.recipeLabels.some(
        ({ label }) => label.id === recipeShare.label?.id,
      );
    case "RECIPE":
      return recipeShare.recipe?.id === recipe.id;
  }
};

const includesLabel = (
  recipeShare: RecipeShareSummary,
  label: LabelSummary,
): boolean => {
  if (recipeShare.ownerUser.id !== label.userId) return false;

  switch (recipeShare.type) {
    case "ALL_RECIPES":
      return true;
    case "LABEL":
      return recipeShare.label?.id === label.id;
    case "RECIPE":
      return false;
  }
};

export const filterRecipeShares = (
  {
    sharedByMe,
    sharedWithMe,
  }: RouterOutputs["recipeShares"]["getRecipeShares"],
  { userId, recipe, label, type, direction }: RecipeSharesFilter,
): RouterOutputs["recipeShares"]["getRecipeShares"] => {
  const isMatching = (recipeShare: RecipeShareSummary) =>
    (!type || recipeShare.type === type) &&
    (!userId ||
      recipeShare.ownerUser.id === userId ||
      recipeShare.recipientUser.id === userId) &&
    (!recipe || includesRecipe(recipeShare, recipe)) &&
    (!label || includesLabel(recipeShare, label));

  return {
    sharedByMe:
      direction === "sharedWithMe" ? [] : sharedByMe.filter(isMatching),
    sharedWithMe:
      direction === "sharedByMe" ? [] : sharedWithMe.filter(isMatching),
  };
};
