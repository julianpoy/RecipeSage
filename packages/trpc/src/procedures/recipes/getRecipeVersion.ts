import {
  prisma,
  recipeVersionSummary,
  recipeVersionSummarySchema,
} from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { getRecipeAccessLevelsById } from "@recipesage/util/server/db";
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
      },
      ...recipeVersionSummary,
    });

    if (!version) {
      throw new TRPCError({
        message: "Recipe version not found",
        code: "NOT_FOUND",
      });
    }

    const accessLevelsById = await getRecipeAccessLevelsById(
      ctx.session.userId,
      [version.recipeId],
    );
    const accessLevel = accessLevelsById.get(version.recipeId);
    if (accessLevel !== "OWNER" && accessLevel !== "EDITOR") {
      throw new TRPCError({
        message: "You can only see past versions of recipes that you can edit",
        code: "FORBIDDEN",
      });
    }

    return {
      ...version,
      notes: sanitizeRemoveHtmlFromString(version.notes),
      ingredients: sanitizeRemoveHtmlFromString(version.ingredients),
      instructions: sanitizeRemoveHtmlFromString(version.instructions),
    };
  });
