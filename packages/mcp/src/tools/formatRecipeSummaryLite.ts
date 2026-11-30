import type { RecipeSummaryLite } from "@recipesage/prisma";
import { getAppUrl } from "@recipesage/util/server/general";

export const formatRecipeSummaryLite = (
  recipe: RecipeSummaryLite,
  userId: string,
) => ({
  id: recipe.id,
  title: recipe.title,
  description: recipe.description,
  yield: recipe.yield,
  activeTime: recipe.activeTime,
  totalTime: recipe.totalTime,
  source: recipe.source,
  url: recipe.url,
  folder: recipe.folder,
  rating: recipe.rating,
  lastMadeAt: recipe.lastMadeAt,
  labels: recipe.recipeLabels.map((recipeLabel) => recipeLabel.label.title),
  isOwnRecipe: recipe.userId === userId,
  ownerName: recipe.user.name,
  createdAt: recipe.createdAt,
  updatedAt: recipe.updatedAt,
  appUrl: getAppUrl(`/recipe/${recipe.id}`),
});
