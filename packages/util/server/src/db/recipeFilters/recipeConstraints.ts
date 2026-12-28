import { type NutritionFilter } from "@recipesage/prisma";

export interface RecipeConstraints {
  sessionUserId?: string;
  userIds: string[];
  friendIds?: Set<string>;
  folder?: string;
  recipeIds?: string[];
  labelFilter?: {
    titles: string[];
    mustMatchAll?: boolean;
    labelOwner: "sessionUser" | "recipeOwner";
  };
  ratings?: (number | null)[];
  nutritionFilter?: NutritionFilter;
}
