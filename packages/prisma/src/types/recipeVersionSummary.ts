import type { Prisma } from "../prisma/generated/client";
import { z } from "zod";

export const recipeVersionSummary = {
  select: {
    id: true,
    recipeId: true,
    replacedAt: true,
    title: true,
    description: true,
    yield: true,
    activeTime: true,
    totalTime: true,
    source: true,
    url: true,
    notes: true,
    ingredients: true,
    instructions: true,
    nutritionServingSize: true,
    nutritionCalories: true,
    nutritionTotalFat: true,
    nutritionSaturatedFat: true,
    nutritionTransFat: true,
    nutritionPolyunsaturatedFat: true,
    nutritionMonounsaturatedFat: true,
    nutritionCholesterol: true,
    nutritionSodium: true,
    nutritionTotalCarbs: true,
    nutritionDietaryFiber: true,
    nutritionTotalSugars: true,
    nutritionAddedSugars: true,
    nutritionProtein: true,
    nutritionVitaminD: true,
    nutritionCalcium: true,
    nutritionIron: true,
    nutritionPotassium: true,
    nutritionOtherDetails: true,
    recipeVersionImages: {
      select: {
        id: true,
        order: true,
        imageId: true,
        image: {
          select: {
            id: true,
            location: true,
          },
        },
      },
      orderBy: {
        order: "asc",
      },
    },
  },
} satisfies Prisma.RecipeVersionFindFirstArgs;

export type RecipeVersionSummary = Prisma.RecipeVersionGetPayload<
  typeof recipeVersionSummary
>;

export const recipeVersionSummarySchema = z.object({
  id: z.uuid(),
  recipeId: z.uuid(),
  replacedAt: z.date(),
  title: z.string(),
  description: z.string(),
  yield: z.string(),
  activeTime: z.string(),
  totalTime: z.string(),
  source: z.string(),
  url: z.string(),
  notes: z.string(),
  ingredients: z.string(),
  instructions: z.string(),
  nutritionServingSize: z.string().nullable(),
  nutritionCalories: z.number().nullable(),
  nutritionTotalFat: z.number().nullable(),
  nutritionSaturatedFat: z.number().nullable(),
  nutritionTransFat: z.number().nullable(),
  nutritionPolyunsaturatedFat: z.number().nullable(),
  nutritionMonounsaturatedFat: z.number().nullable(),
  nutritionCholesterol: z.number().nullable(),
  nutritionSodium: z.number().nullable(),
  nutritionTotalCarbs: z.number().nullable(),
  nutritionDietaryFiber: z.number().nullable(),
  nutritionTotalSugars: z.number().nullable(),
  nutritionAddedSugars: z.number().nullable(),
  nutritionProtein: z.number().nullable(),
  nutritionVitaminD: z.number().nullable(),
  nutritionCalcium: z.number().nullable(),
  nutritionIron: z.number().nullable(),
  nutritionPotassium: z.number().nullable(),
  nutritionOtherDetails: z.string().nullable(),
  recipeVersionImages: z.array(
    z.object({
      id: z.uuid(),
      order: z.number().int(),
      imageId: z.uuid(),
      image: z.object({
        id: z.uuid(),
        location: z.string(),
      }),
    }),
  ),
});

const _checkSchemaSatisfiesType = {} as z.infer<
  typeof recipeVersionSummarySchema
> satisfies RecipeVersionSummary;
const _checkTypeSatisfiesSchema = {} as RecipeVersionSummary satisfies z.infer<
  typeof recipeVersionSummarySchema
>;
