import { publicProcedure } from "../../trpc";
import { listRecipesBySearchTerm } from "./listRecipesBySearchTerm";
import { searchRecipesInputSchema } from "./searchRecipesInputSchema";
import { recipeListOutputSchema } from "./recipeListOutputSchema";

// TODO(old-apps): Remove when v4.1.x apps are no longer in use, newer apps use searchRecipesV2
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
