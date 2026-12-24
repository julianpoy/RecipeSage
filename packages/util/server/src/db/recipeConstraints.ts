import { type NutritionFilter } from "@recipesage/prisma";

export interface RecipeConstraints {
  sessionUserId?: string;
  userIds: string[];
  // TODO(old-apps): Remove the fallback for a missing labelUserIds together with getRecipes and searchRecipes
  labelUserIds?: string[];
  friendIds?: Set<string>;
  folder?: string;
  recipeIds?: string[];
  labels?: string[];
  labelIntersection?: boolean;
  ratings?: (number | null)[];
  nutritionFilter?: NutritionFilter;
}
