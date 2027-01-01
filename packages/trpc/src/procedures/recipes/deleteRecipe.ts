import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  broadcastRecipeSharesUpdated,
  deleteRecipesAndEnqueueImageDeletion,
} from "@recipesage/util/server/general";

export const deleteRecipe = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipes/deleteRecipe",
      tags: ["recipes"],
      summary: "Delete a recipe",
      protect: true,
    },
  })
  .input(
    z.object({
      id: z.uuid(),
    }),
  )
  .output(z.string())
  .mutation(async ({ ctx, input }) => {
    const recipe = await prisma.recipe.findUnique({
      where: {
        id: input.id,
      },
    });

    if (!recipe) {
      throw new TRPCError({
        message: "Recipe not found",
        code: "NOT_FOUND",
      });
    }
    if (recipe.userId !== ctx.session.userId) {
      throw new TRPCError({
        message: "Only the owner of a recipe can delete it",
        code: "FORBIDDEN",
      });
    }

    const recipeShares = await prisma.recipeShare.findMany({
      where: {
        ownerUserId: ctx.session.userId,
      },
      distinct: ["recipientUserId"],
    });

    await prisma.$transaction(
      async (tx) => {
        await deleteRecipesAndEnqueueImageDeletion(
          ctx.session.userId,
          {
            id: recipe.id,
          },
          tx,
        );
      },
      {
        timeout: 60000,
      },
    );

    broadcastRecipeSharesUpdated(recipeShares);

    return "Ok";
  });
