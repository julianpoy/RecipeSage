import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import {
  getImageIdsOwnedByOtherUsers,
  hangingImageWhere,
  markRecipesForResync,
} from "@recipesage/util/server/db";
import {
  broadcastRecipeSharesUpdated,
  enqueueImageDeletion,
} from "@recipesage/util/server/general";
import { z } from "zod";

export const deleteAllRecipes = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipes/deleteAllRecipes",
      tags: ["recipes"],
      summary: "Delete all recipes belonging to the caller",
      protect: true,
    },
  })
  .output(z.string())
  .mutation(async ({ ctx }) => {
    const recipeShares = await prisma.recipeShare.findMany({
      where: {
        ownerUserId: ctx.session.userId,
      },
      distinct: ["recipientUserId"],
    });

    await prisma.$transaction(
      async (tx) => {
        await markRecipesForResync(
          {
            recipeLinks: {
              some: {
                linkedRecipe: {
                  userId: ctx.session.userId,
                },
              },
            },
          },
          tx,
        );

        const otherUsersImageIds = await getImageIdsOwnedByOtherUsers(
          ctx.session.userId,
          tx,
        );

        await tx.recipe.deleteMany({
          where: {
            userId: ctx.session.userId,
          },
        });

        const hangingImages = await tx.image.findMany({
          where: {
            userId: ctx.session.userId,
            ...hangingImageWhere,
          },
          select: {
            id: true,
          },
        });

        await enqueueImageDeletion([
          ...hangingImages.map((image) => image.id),
          ...otherUsersImageIds,
        ]);
      },
      {
        timeout: 60000,
      },
    );

    broadcastRecipeSharesUpdated(recipeShares);

    return "Ok";
  });
