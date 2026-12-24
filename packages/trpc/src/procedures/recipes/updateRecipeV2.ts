import { TRPCError } from "@trpc/server";
import { authenticatedProcedure } from "../../trpc";
import {
  updateRecipeV2InputSchema,
  updateRecipeOutputSchema,
} from "./recipeUpdateSchemas";
import { saveRecipeChanges } from "./saveRecipeChanges";

const NON_CONTENT_KEYS = new Set([
  "id",
  "rating",
  "lastMadeAt",
  "labelIds",
  "folder",
  "expectedUpdatedAt",
  "expectedLinkedRecipeIds",
]);

export const updateRecipeV2 = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipes/updateRecipeV2",
      tags: ["recipes"],
      summary:
        "Update a recipe. Changing its content requires expectedUpdatedAt, and changing linkedRecipeIds also requires expectedLinkedRecipeIds.",
      protect: true,
    },
  })
  .input(updateRecipeV2InputSchema)
  .output(updateRecipeOutputSchema)
  .mutation(({ ctx, input }) => {
    const hasContentInput = Object.entries(input).some(
      ([key, value]) => !NON_CONTENT_KEYS.has(key) && value !== undefined,
    );
    if (hasContentInput && !input.expectedUpdatedAt) {
      throw new TRPCError({
        message: "expectedUpdatedAt is required to change a recipe's content",
        code: "BAD_REQUEST",
      });
    }
    if (input.linkedRecipeIds && !input.expectedLinkedRecipeIds) {
      throw new TRPCError({
        message:
          "expectedLinkedRecipeIds is required to change a recipe's linked recipes",
        code: "BAD_REQUEST",
      });
    }

    return saveRecipeChanges(ctx.session.userId, input);
  });
