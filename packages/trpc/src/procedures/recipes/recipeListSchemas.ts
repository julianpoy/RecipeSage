import {
  nutritionFilterSchema,
  recipeSummaryLiteSchema,
} from "@recipesage/prisma";
import { SEARCH_TERM_LENGTH_LIMIT } from "@recipesage/util/shared";
import { z } from "zod";

const recipeFiltersSchema = z.object({
  userIds: z.array(z.uuid()).optional(),
  folder: z.enum(["main", "inbox"]),
  labels: z.array(z.string()).optional(),
  labelIntersection: z.boolean().optional(),
  includeAllFriends: z.boolean().optional(),
  ratings: z
    .array(z.union([z.number().int().min(0).max(5), z.null()]))
    .optional(),
  nutritionFilter: nutritionFilterSchema.optional(),
});

export const getRecipesInputSchema = recipeFiltersSchema.extend({
  orderBy: z.enum(["title", "createdAt", "updatedAt", "lastMadeAt"]),
  orderDirection: z.enum(["asc", "desc"]),
  offset: z.number().min(0),
  limit: z.number().min(1).max(200),
  recipeIds: z.array(z.uuid()).optional(),
});

export const searchRecipesInputSchema = recipeFiltersSchema.extend({
  searchTerm: z.string().min(1).max(SEARCH_TERM_LENGTH_LIMIT),
});

export const recipeListOutputSchema = z.object({
  recipes: z.array(recipeSummaryLiteSchema),
  totalCount: z.number().int(),
});
