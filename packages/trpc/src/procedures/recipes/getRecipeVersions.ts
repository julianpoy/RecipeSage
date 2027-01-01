import {
  prisma,
  recipeVersionSummaryLite,
  recipeVersionSummaryLiteSchema,
} from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { getRecipeAccessLevelsById } from "@recipesage/util/server/db";

export const getRecipeVersions = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/recipes/getRecipeVersions",
      tags: ["recipes"],
      summary: "List the saved past versions of a recipe, newest first",
      protect: true,
    },
  })
  .input(
    z.object({
      recipeId: z.uuid(),
    }),
  )
  .output(z.array(recipeVersionSummaryLiteSchema))
  .query(async ({ ctx, input }) => {
    const accessLevelsById = await getRecipeAccessLevelsById(
      ctx.session.userId,
      [input.recipeId],
    );
    const accessLevel = accessLevelsById.get(input.recipeId);
    if (!accessLevel) {
      throw new TRPCError({
        message: "Recipe not found",
        code: "NOT_FOUND",
      });
    }
    if (accessLevel !== "OWNER" && accessLevel !== "EDITOR") {
      throw new TRPCError({
        message: "You can only see past versions of recipes that you can edit",
        code: "FORBIDDEN",
      });
    }

    return prisma.recipeVersion.findMany({
      where: {
        recipeId: input.recipeId,
      },
      ...recipeVersionSummaryLite,
      orderBy: {
        replacedAt: "desc",
      },
    });
  });
