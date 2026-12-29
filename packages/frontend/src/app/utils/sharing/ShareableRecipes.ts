import type { ShareableContent } from "./ShareableContent";

export type ShareableRecipes = Extract<
  ShareableContent,
  { type: "ALL_RECIPES" | "LABEL" | "RECIPE" }
>;
