import type { RecipeShareSummary } from "@recipesage/prisma";
import type { ShareableRecipes } from "./ShareableRecipes";

export const getShareableRecipes = ({
  type,
  recipe,
  label,
}: RecipeShareSummary): ShareableRecipes => {
  switch (type) {
    case "ALL_RECIPES":
      return { type };
    case "LABEL":
      return { type, id: label?.id ?? "", title: label?.title ?? "" };
    case "RECIPE":
      return { type, id: recipe?.id ?? "", title: recipe?.title ?? "" };
  }
};
