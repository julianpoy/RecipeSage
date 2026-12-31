import { prisma, RecipeShareAccessLevel } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { getIsBlockBetweenUsers } from "@recipesage/util/server/db";
import {
  WSBroadcastEventType,
  broadcastRecipeSharesUpdated,
  broadcastWSEventIgnoringErrors,
} from "@recipesage/util/server/general";
import { getShareTargetsOfFriendsOnlyItems } from "./getShareTargetsOfFriendsOnlyItems";

export const createFriendship = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/createFriendship",
      tags: ["users"],
      summary:
        "Create a friendship from the caller to another user, accepting an incoming request if one exists",
      protect: true,
    },
  })
  .input(
    z.object({
      friendId: z.uuid(),
    }),
  )
  .output(z.string())
  .mutation(async ({ input, ctx }): Promise<string> => {
    if (input.friendId === ctx.session.userId) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "You can't create a friendship with yourself",
      });
    }

    const [targetUser, isBlockBetweenUsers] = await Promise.all([
      prisma.user.findUnique({
        where: {
          id: input.friendId,
        },
        select: {
          id: true,
        },
      }),
      getIsBlockBetweenUsers(ctx.session.userId, [input.friendId]),
    ]);
    if (!targetUser || isBlockBetweenUsers) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "No user found with that id",
      });
    }

    const addedShares = await prisma.$transaction(
      async (tx) => {
        const { count: createdCount } = await tx.friendship.createMany({
          data: [
            {
              userId: ctx.session.userId,
              friendId: input.friendId,
              sharesFriendsOnlyItemsWhenAccepted: !ctx.appVersion,
            },
          ],
          skipDuplicates: true,
        });
        if (!createdCount) return [];

        const friendships = await tx.friendship.findMany({
          where: {
            OR: [
              {
                userId: ctx.session.userId,
                friendId: input.friendId,
              },
              {
                userId: input.friendId,
                friendId: ctx.session.userId,
              },
            ],
          },
        });
        const isAccepted = friendships.length === 2;
        if (!isAccepted) return [];

        const addedShares = [];
        for (const friendship of friendships) {
          if (!friendship.sharesFriendsOnlyItemsWhenAccepted) continue;

          const shareTargets = await getShareTargetsOfFriendsOnlyItems(
            friendship.userId,
            tx,
          );
          addedShares.push(
            ...shareTargets.map((target) => ({
              ...target,
              ownerUserId: friendship.userId,
              recipientUserId: friendship.friendId,
              accessLevel: RecipeShareAccessLevel.VIEWER,
            })),
          );
        }
        await tx.recipeShare.createMany({
          data: addedShares,
          skipDuplicates: true,
        });
        return addedShares;
      },
      {
        timeout: 30000,
      },
    );

    broadcastRecipeSharesUpdated(addedShares);
    for (const subscriberId of [ctx.session.userId, input.friendId]) {
      broadcastWSEventIgnoringErrors(
        subscriberId,
        WSBroadcastEventType.FriendshipsUpdated,
        {},
      );
    }

    return "Created";
  });
