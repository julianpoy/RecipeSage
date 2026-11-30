import type { z } from "zod";
import type { recipeNutritionSchema } from "./recipeNutritionSchema";

export const toRecipeNutritionFields = (
  nutrition: z.infer<typeof recipeNutritionSchema> | undefined,
) => ({
  nutritionServingSize: nutrition?.servingSize,
  nutritionCalories: nutrition?.calories,
  nutritionTotalFat: nutrition?.totalFat,
  nutritionSaturatedFat: nutrition?.saturatedFat,
  nutritionTransFat: nutrition?.transFat,
  nutritionPolyunsaturatedFat: nutrition?.polyunsaturatedFat,
  nutritionMonounsaturatedFat: nutrition?.monounsaturatedFat,
  nutritionCholesterol: nutrition?.cholesterol,
  nutritionSodium: nutrition?.sodium,
  nutritionTotalCarbs: nutrition?.totalCarbs,
  nutritionDietaryFiber: nutrition?.dietaryFiber,
  nutritionTotalSugars: nutrition?.totalSugars,
  nutritionAddedSugars: nutrition?.addedSugars,
  nutritionProtein: nutrition?.protein,
  nutritionVitaminD: nutrition?.vitaminD,
  nutritionCalcium: nutrition?.calcium,
  nutritionIron: nutrition?.iron,
  nutritionPotassium: nutrition?.potassium,
  nutritionOtherDetails: nutrition?.otherDetails,
});
