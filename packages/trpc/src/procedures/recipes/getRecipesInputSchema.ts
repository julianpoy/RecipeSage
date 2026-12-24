import { z } from "zod";
import { recipeFiltersSchema } from "./recipeFiltersSchema";

export const getRecipesInputSchema = recipeFiltersSchema.extend({
  orderBy: z.enum(["title", "createdAt", "updatedAt", "lastMadeAt"]),
  orderDirection: z.enum(["asc", "desc"]),
  offset: z.number().min(0),
  limit: z.number().min(1).max(200),
  recipeIds: z.array(z.uuid()).optional(),
});
