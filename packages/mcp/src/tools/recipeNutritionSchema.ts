import { z } from "zod";

const nutritionValue = (unit: string) =>
  z.number().min(0).nullable().optional().describe(`Amount in ${unit}`);

export const recipeNutritionSchema = z
  .object({
    servingSize: z
      .string()
      .max(254)
      .nullable()
      .optional()
      .describe('The serving size these values apply to, e.g. "1 cup"'),
    calories: nutritionValue("kcal"),
    totalFat: nutritionValue("g"),
    saturatedFat: nutritionValue("g"),
    transFat: nutritionValue("g"),
    polyunsaturatedFat: nutritionValue("g"),
    monounsaturatedFat: nutritionValue("g"),
    cholesterol: nutritionValue("mg"),
    sodium: nutritionValue("mg"),
    totalCarbs: nutritionValue("g"),
    dietaryFiber: nutritionValue("g"),
    totalSugars: nutritionValue("g"),
    addedSugars: nutritionValue("g"),
    protein: nutritionValue("g"),
    vitaminD: nutritionValue("mcg"),
    calcium: nutritionValue("mg"),
    iron: nutritionValue("mg"),
    potassium: nutritionValue("mg"),
    otherDetails: z
      .string()
      .max(10000)
      .nullable()
      .optional()
      .describe("Any other nutrition details as free text"),
  })
  .describe(
    "Nutrition facts per serving. Omit a field to leave it unchanged, or pass null to clear it.",
  );
