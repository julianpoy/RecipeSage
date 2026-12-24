import { nutritionFilterSchema } from "@recipesage/prisma";
import { z } from "zod";

export const recipeFiltersSchema = z.object({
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
