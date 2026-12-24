import { recipeSummaryLiteSchema } from "@recipesage/prisma";
import { z } from "zod";

export const recipeListOutputSchema = z.object({
  recipes: z.array(recipeSummaryLiteSchema),
  totalCount: z.number().int(),
});
