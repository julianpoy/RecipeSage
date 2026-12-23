import {
  prisma,
  recipeVersionSummaryLite,
  recipeVersionSummaryLiteSchema,
} from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { getEditableRecipeWhere } from "@recipesage/util/server/db";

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
    const recipe = await prisma.recipe.findUnique({
      where: {
        id: input.recipeId,
        AND: await getEditableRecipeWhere(ctx.session.userId),
      },
      select: {
        recipeVersions: {
          ...recipeVersionSummaryLite,
          orderBy: {
            replacedAt: "desc",
          },
        },
      },
    });

    if (!recipe) {
      throw new TRPCError({
        message: "Recipe not found",
        code: "NOT_FOUND",
      });
    }

    return recipe.recipeVersions;
  });
