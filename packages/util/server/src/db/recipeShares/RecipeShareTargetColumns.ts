import type { RecipeShare } from "@recipesage/prisma";

export type RecipeShareTargetColumns = Pick<
  RecipeShare,
  "type" | "recipeId" | "labelId"
>;
