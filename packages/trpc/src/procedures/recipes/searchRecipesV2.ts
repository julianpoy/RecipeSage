import { publicProcedure } from "../../trpc";
import { listRecipesBySearchTerm } from "./listRecipesBySearchTerm";
import { searchRecipesInputSchema } from "./searchRecipesInputSchema";
import { recipeListOutputSchema } from "./recipeListOutputSchema";

export const searchRecipesV2 = publicProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipes/searchRecipesV2",
      tags: ["recipes"],
      summary:
        "Full-text search over recipes. Labels are the caller's own labels, or the labels of userIds if it is provided.",
      protect: false,
    },
  })
  .input(searchRecipesInputSchema)
  .output(recipeListOutputSchema)
  .query(({ ctx, input }) => {
    const viewerUserId = ctx.session?.userId;
    return listRecipesBySearchTerm(input, {
      viewerUserId,
      labelUserIds: input.userIds ?? (viewerUserId ? [viewerUserId] : []),
    });
  });
