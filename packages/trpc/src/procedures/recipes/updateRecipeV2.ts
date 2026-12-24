import { TRPCError } from "@trpc/server";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { updateRecipeV2InputSchema } from "./updateRecipeV2InputSchema";
import { hasRecipeContentInput } from "./hasRecipeContentInput";
import { saveRecipeChanges } from "./saveRecipeChanges";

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
  .output(
    z.object({
      id: z.uuid(),
    }),
  )
  .mutation(({ ctx, input }) => {
    if (hasRecipeContentInput(input) && !input.expectedUpdatedAt) {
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
