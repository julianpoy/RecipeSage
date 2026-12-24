import { publicProcedure } from "../../trpc";
import { listRecipes } from "./listRecipes";
import { getRecipesInputSchema } from "./getRecipesInputSchema";
import { recipeListOutputSchema } from "./recipeListOutputSchema";

// TODO(old-apps): Remove when v4.1.x apps are no longer in use, newer apps use getRecipesV2
export const getRecipes = publicProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipes/getRecipes",
      tags: ["recipes"],
      summary:
        "List recipes for one or more users with filters and paging. Labels of the caller's friends also match if includeAllFriends is set. Older apps use this, use getRecipesV2 instead.",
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
  .query(({ ctx, input }) =>
    listRecipes(input, { viewerUserId: ctx.session?.userId }),
  );
