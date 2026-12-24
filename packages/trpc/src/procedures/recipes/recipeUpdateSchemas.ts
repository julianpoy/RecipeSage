import { z } from "zod";

// TODO(old-apps): Merge into updateRecipeV2InputSchema when updateRecipe is removed
export const updateRecipeInputSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1).max(254).optional(),
  description: z.string().optional(),
  yield: z.string().optional(),
  activeTime: z.string().optional(),
  totalTime: z.string().optional(),
  source: z.string().optional(),
  url: z.string().optional(),
  notes: z.string().optional(),
  ingredients: z.string().optional(),
  instructions: z.string().optional(),
  rating: z.number().min(1).max(5).nullable().optional(),
  folder: z.union([z.literal("main"), z.literal("inbox")]).optional(),
  labelIds: z.array(z.uuid()).optional(),
  imageIds: z.array(z.uuid()).optional(),
  lastMadeAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  linkedRecipeIds: z.array(z.uuid()).max(100).optional(),
  nutritionServingSize: z.string().nullable().optional(),
  nutritionCalories: z.number().min(0).nullable().optional(),
  nutritionTotalFat: z.number().min(0).nullable().optional(),
  nutritionSaturatedFat: z.number().min(0).nullable().optional(),
  nutritionTransFat: z.number().min(0).nullable().optional(),
  nutritionPolyunsaturatedFat: z.number().min(0).nullable().optional(),
  nutritionMonounsaturatedFat: z.number().min(0).nullable().optional(),
  nutritionCholesterol: z.number().min(0).nullable().optional(),
  nutritionSodium: z.number().min(0).nullable().optional(),
  nutritionTotalCarbs: z.number().min(0).nullable().optional(),
  nutritionDietaryFiber: z.number().min(0).nullable().optional(),
  nutritionTotalSugars: z.number().min(0).nullable().optional(),
  nutritionAddedSugars: z.number().min(0).nullable().optional(),
  nutritionProtein: z.number().min(0).nullable().optional(),
  nutritionVitaminD: z.number().min(0).nullable().optional(),
  nutritionCalcium: z.number().min(0).nullable().optional(),
  nutritionIron: z.number().min(0).nullable().optional(),
  nutritionPotassium: z.number().min(0).nullable().optional(),
  nutritionOtherDetails: z.string().nullable().optional(),
});

export const updateRecipeV2InputSchema = updateRecipeInputSchema.extend({
  expectedUpdatedAt: z.iso
    .datetime()
    .optional()
    .describe(
      "The updatedAt of the recipe when it was loaded for editing. The update is rejected with a conflict if the recipe content was changed since then.",
    ),
  expectedLinkedRecipeIds: z
    .array(z.uuid())
    .optional()
    .describe(
      "The linked recipes when the recipe was loaded for editing. Changing linkedRecipeIds is rejected with a conflict if they were changed since then.",
    ),
});

export const updateRecipeOutputSchema = z.object({
  id: z.uuid(),
});
