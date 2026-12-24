import { SEARCH_TERM_LENGTH_LIMIT } from "@recipesage/util/shared";
import { z } from "zod";
import { recipeFiltersSchema } from "./recipeFiltersSchema";

export const searchRecipesInputSchema = recipeFiltersSchema.extend({
  searchTerm: z.string().min(1).max(SEARCH_TERM_LENGTH_LIMIT),
});
