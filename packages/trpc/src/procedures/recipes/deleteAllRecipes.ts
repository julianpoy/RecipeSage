import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import {
  detachRecipesFromItems,
  enqueueImageDeletionByOwner,
  getOtherUsersRecipeImageIds,
  hangingImageWhere,
  markRecipesForResync,
} from "@recipesage/util/server/db";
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

        const otherUsersImageIds = await getOtherUsersRecipeImageIds(
          ctx.session.userId,
          tx,
        );
        await detachRecipesFromItems(
          {
            userId: ctx.session.userId,
          },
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

        await enqueueImageDeletionByOwner(
          [...hangingImages.map((image) => image.id), ...otherUsersImageIds],
          tx,
        );
      },
      {
        timeout: 60000,
      },
    );

    return "Ok";
  });
