import type { ShareTarget } from "./ShareTarget";

export type RecipeShareTarget = Extract<
  ShareTarget,
  { type: "ALL_RECIPES" | "LABEL" | "RECIPE" }
>;
