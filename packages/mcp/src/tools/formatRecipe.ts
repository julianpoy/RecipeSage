import type { RecipeAccessLevel, RecipeSummary } from "@recipesage/prisma";
import { resolveStorageLocationToPublicUrl } from "@recipesage/util/server/general";
import { formatRecipeSummaryLite } from "./formatRecipeSummaryLite";

export const formatRecipe = (
  recipe: RecipeSummary & { accessLevel: RecipeAccessLevel },
  userId: string,
) => ({
  ...formatRecipeSummaryLite(recipe, userId),
  syncUpdatedAt: recipe.syncUpdatedAt,
  accessLevel: recipe.accessLevel,
  ingredients: recipe.ingredients,
  instructions: recipe.instructions,
  notes: recipe.notes,
  linkedRecipes: recipe.recipeLinks.map((recipeLink) => ({
    id: recipeLink.linkedRecipe.id,
    title: recipeLink.linkedRecipe.title,
  })),
  images: [...recipe.recipeImages]
    .sort((a, b) => a.order - b.order)
    .map((recipeImage) => ({
      id: recipeImage.image.id,
      url: resolveStorageLocationToPublicUrl(recipeImage.image.location),
    })),
  nutrition: {
    servingSize: recipe.nutritionServingSize,
    calories: recipe.nutritionCalories,
    totalFat: recipe.nutritionTotalFat,
    saturatedFat: recipe.nutritionSaturatedFat,
    transFat: recipe.nutritionTransFat,
    polyunsaturatedFat: recipe.nutritionPolyunsaturatedFat,
    monounsaturatedFat: recipe.nutritionMonounsaturatedFat,
    cholesterol: recipe.nutritionCholesterol,
    sodium: recipe.nutritionSodium,
    totalCarbs: recipe.nutritionTotalCarbs,
    dietaryFiber: recipe.nutritionDietaryFiber,
    totalSugars: recipe.nutritionTotalSugars,
    addedSugars: recipe.nutritionAddedSugars,
    protein: recipe.nutritionProtein,
    vitaminD: recipe.nutritionVitaminD,
    calcium: recipe.nutritionCalcium,
    iron: recipe.nutritionIron,
    potassium: recipe.nutritionPotassium,
    otherDetails: recipe.nutritionOtherDetails,
  },
});
