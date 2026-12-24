import { publicProcedure } from "../../trpc";
import { listRecipesBySearchTerm } from "./listRecipesBySearchTerm";
import {
  searchRecipesInputSchema,
  recipeListOutputSchema,
} from "./recipeListSchemas";

export const searchRecipes = publicProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipes/searchRecipes",
      tags: ["recipes"],
      summary:
        "Full-text search over recipes. Labels of the caller's friends also match if includeAllFriends is set. Older apps use this, use searchRecipesV2 instead.",
      protect: false,
    },
  })
  .input(searchRecipesInputSchema)
  .output(recipeListOutputSchema)
  .query(({ ctx, input }) =>
    listRecipesBySearchTerm(input, { viewerUserId: ctx.session?.userId }),
  );
