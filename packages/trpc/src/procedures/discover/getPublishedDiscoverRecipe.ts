import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { prisma } from "@recipesage/prisma";

export const getPublishedDiscoverRecipe = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/discover/getPublishedDiscoverRecipe",
      tags: ["discover"],
      summary:
        "Find the discover recipe you published from one of your recipes",
      protect: true,
    },
  })
  .input(
    z.object({
      recipeId: z.uuid(),
    }),
  )
  .output(
    z.object({
      id: z.uuid().nullable(),
    }),
  )
  .query(async ({ ctx, input }) => {
    const discoverRecipe = await prisma.discoverRecipe.findFirst({
      where: {
        sourceRecipeId: input.recipeId,
        authorId: ctx.session.userId,
        deletedAt: null,
      },
      select: {
        id: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return {
      id: discoverRecipe?.id ?? null,
    };
  });
