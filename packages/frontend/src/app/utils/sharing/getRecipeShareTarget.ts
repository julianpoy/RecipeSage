import type { RecipeShareSummary } from "@recipesage/prisma";
import type { RecipeShareTarget } from "./RecipeShareTarget";

export const getRecipeShareTarget = ({
  type,
  recipe,
  label,
}: RecipeShareSummary): RecipeShareTarget => {
  switch (type) {
    case "ALL_RECIPES":
      return { type };
    case "LABEL":
      return { type, id: label?.id ?? "", title: label?.title ?? "" };
    case "RECIPE":
      return { type, id: recipe?.id ?? "", title: recipe?.title ?? "" };
  }
};
