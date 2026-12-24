import { publicProcedure } from "../../trpc";
import { listRecipes } from "./listRecipes";
import { getRecipesInputSchema } from "./getRecipesInputSchema";
import { recipeListOutputSchema } from "./recipeListOutputSchema";

export const getRecipesV2 = publicProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipes/getRecipesV2",
      tags: ["recipes"],
      summary:
        "List recipes for one or more users with filters and paging. Labels are the caller's own labels, or the labels of userIds if it is provided.",
      description:
        "Callable without authentication when userIds is provided. Responds 401 if neither userIds nor a session token is supplied.",
      protect: false,
      errorResponses: {
        400: "Invalid input data",
        401: "Neither userIds nor a session was provided",
        500: "Internal server error",
      },
    },
  })
  .input(getRecipesInputSchema)
  .output(recipeListOutputSchema)
  .query(({ ctx, input }) => {
    const viewerUserId = ctx.session?.userId;
    return listRecipes(input, {
      viewerUserId,
      labelUserIds: input.userIds ?? (viewerUserId ? [viewerUserId] : []),
    });
  });
