import { authenticatedProcedure } from "../../trpc";
import { prisma } from "@recipesage/prisma";
import {
  broadcastWSEventIgnoringErrors,
  enqueueImageDeletion,
  revokeAppleAuthTokens,
  WSBroadcastEventType,
} from "@recipesage/util/server/general";
import {
  getFriendshipUserIds,
  getImageIdsOwnedByOtherUsers,
  hangingImageWhere,
  markRecipesForResync,
} from "@recipesage/util/server/db";
import { z } from "zod";

export const deleteUser = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/deleteUser",
      tags: ["users"],
      summary: "Delete the caller's account and all associated data",
      protect: true,
    },
  })
  .output(z.string())
  .mutation(async ({ ctx }): Promise<string> => {
    const appleAuthTokens = await prisma.appleAuthToken.findMany({
      where: {
        userId: ctx.session.userId,
      },
    });
    const { friends, incomingRequests, outgoingRequests } =
      await getFriendshipUserIds(ctx.session.userId);

    await prisma.$transaction(
      async (tx) => {
        await markRecipesForResync(
          {
            OR: [
              {
                recipeLinks: {
                  some: {
                    linkedRecipe: {
                      userId: ctx.session.userId,
                    },
                  },
                },
              },
              {
                fromUserId: ctx.session.userId,
              },
            ],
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
        await tx.userProfileImage.deleteMany({
          where: {
            userId: ctx.session.userId,
          },
        });
        await tx.discoverRecipe.deleteMany({
          where: {
            authorId: ctx.session.userId,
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

        await tx.user.delete({
          where: {
            id: ctx.session.userId,
          },
        });

        await enqueueImageDeletion([
          ...hangingImages.map((image) => image.id),
          ...otherUsersImageIds,
        ]);
      },
      {
        timeout: 300000,
      },
    );

    for (const userId of [
      ...friends,
      ...incomingRequests,
      ...outgoingRequests,
    ]) {
      broadcastWSEventIgnoringErrors(
        userId,
        WSBroadcastEventType.FriendshipsUpdated,
        {},
      );
    }

    await revokeAppleAuthTokens(appleAuthTokens);

    return "Deleted";
  });
