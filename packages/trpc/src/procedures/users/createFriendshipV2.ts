import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { getIsBlockBetweenUsers } from "@recipesage/util/server/db";
import {
  WSBroadcastEventType,
  broadcastRecipeSharesUpdated,
  broadcastWSEventIgnoringErrors,
} from "@recipesage/util/server/general";
import { shareFriendsOnlyItemsOfNewFriends } from "./shareFriendsOnlyItemsOfNewFriends";

export const createFriendshipV2 = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/createFriendshipV2",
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
              sharesFriendsOnlyItems: false,
            },
          ],
          skipDuplicates: true,
        });
        if (!createdCount) return [];

        return shareFriendsOnlyItemsOfNewFriends(
          ctx.session.userId,
          input.friendId,
          tx,
        );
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
