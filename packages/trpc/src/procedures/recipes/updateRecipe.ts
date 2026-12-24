import { authenticatedProcedure } from "../../trpc";
import { getCanFriendsEditRecipe } from "@recipesage/util/server/db";
import {
  updateRecipeInputSchema,
  updateRecipeOutputSchema,
} from "./recipeUpdateSchemas";
import { saveRecipeChanges } from "./saveRecipeChanges";

// TODO(old-apps): Remove when v4.1.x apps are no longer in use, newer apps use updateRecipeV2
export const updateRecipe = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipes/updateRecipe",
      tags: ["recipes"],
      summary:
        "Update a recipe. Setting lastMadeAt without linkedRecipeIds changes only lastMadeAt if friends can edit the recipe. Older apps use this, use updateRecipeV2 instead.",
      protect: true,
    },
  })
  .input(updateRecipeInputSchema)
  .output(updateRecipeOutputSchema)
  .mutation(async ({ ctx, input }) => {
    const isOlderAppSettingLastMadeAt =
      input.lastMadeAt !== undefined && input.linkedRecipeIds === undefined;
    if (
      isOlderAppSettingLastMadeAt &&
      (await getCanFriendsEditRecipe(ctx.session.userId, input.id))
    ) {
      return saveRecipeChanges(ctx.session.userId, {
        id: input.id,
        lastMadeAt: input.lastMadeAt,
      });
    }

    return saveRecipeChanges(ctx.session.userId, input);
  });
