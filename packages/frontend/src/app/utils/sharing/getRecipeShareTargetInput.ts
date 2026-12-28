import type { RouterInputs } from "../../services/server-actions/actions-base";
import type { RecipeShareTarget } from "./RecipeShareTarget";

export const getRecipeShareTargetInput = (
  target: RecipeShareTarget,
): RouterInputs["recipeShares"]["upsertRecipeShares"]["shares"][number]["target"] => {
  switch (target.type) {
    case "ALL_RECIPES":
      return { type: "ALL_RECIPES" };
    case "LABEL":
      return { type: "LABEL", labelId: target.id };
    case "RECIPE":
      return { type: "RECIPE", recipeId: target.id };
  }
};
