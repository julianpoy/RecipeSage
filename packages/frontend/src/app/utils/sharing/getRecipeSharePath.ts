import type { RecipeShareSummary } from "@recipesage/prisma";
import { RouteMap } from "../../services/util.service";

export const getRecipeSharePath = ({
  type,
  ownerUser,
  label,
  recipe,
}: RecipeShareSummary): string => {
  switch (type) {
    case "ALL_RECIPES":
      return RouteMap.HomePage.getPath("main", { userId: ownerUser.id });
    case "LABEL":
      return RouteMap.HomePage.getPath("main", {
        userId: ownerUser.id,
        selectedLabels: [label?.title ?? ""],
      });
    case "RECIPE":
      return RouteMap.RecipePage.getPath(recipe?.id ?? "");
  }
};
