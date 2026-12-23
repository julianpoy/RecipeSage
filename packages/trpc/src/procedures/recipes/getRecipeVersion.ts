import {
  prisma,
  recipeVersionSummary,
  recipeVersionSummarySchema,
} from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { getEditableRecipeWhere } from "@recipesage/util/server/db";
import { sanitizeRemoveHtmlFromString } from "@recipesage/util/server/general";

export const getRecipeVersion = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/recipes/getRecipeVersion",
      tags: ["recipes"],
      summary: "Fetch a saved past version of a recipe",
      protect: true,
    },
  })
  .input(
    z.object({
      id: z.uuid(),
    }),
  )
  .output(recipeVersionSummarySchema)
  .query(async ({ ctx, input }) => {
    const version = await prisma.recipeVersion.findUnique({
      where: {
        id: input.id,
        recipe: await getEditableRecipeWhere(ctx.session.userId),
      },
      ...recipeVersionSummary,
    });

    if (!version) {
      throw new TRPCError({
        message: "Recipe version not found",
        code: "NOT_FOUND",
      });
    }

    return {
      ...version,
      notes: sanitizeRemoveHtmlFromString(version.notes),
      ingredients: sanitizeRemoveHtmlFromString(version.ingredients),
      instructions: sanitizeRemoveHtmlFromString(version.instructions),
    };
  });
