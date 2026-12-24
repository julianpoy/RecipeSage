import { prisma } from "@recipesage/prisma";
import { TRPCError } from "@trpc/server";
import {
  getIsBlockBetweenUsers,
  lockUsers,
  upsertRecipeShares,
} from "@recipesage/util/server/db";
import {
  WSBroadcastEventType,
  broadcastRecipeSharesUpdated,
  broadcastWSEventIgnoringErrors,
} from "@recipesage/util/server/general";
import { getShareTargetsOfFriendsOnlyItems } from "./getShareTargetsOfFriendsOnlyItems";

export const saveFriendship = async (
  {
    userId,
    friendId,
  }: {
    userId: string;
    friendId: string;
  },
  // TODO(old-apps): Remove this option together with createFriendship
  { sharesFriendsOnlyItems }: { sharesFriendsOnlyItems: boolean },
): Promise<string> => {
  if (friendId === userId) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "You can't create a friendship with yourself",
    });
  }

  const [targetUser, isBlockBetweenUsers] = await Promise.all([
    prisma.user.findUnique({
      where: {
        id: friendId,
      },
      select: {
        id: true,
      },
    }),
    getIsBlockBetweenUsers(userId, [friendId]),
  ]);
  if (!targetUser || isBlockBetweenUsers) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "No user found with that id",
    });
  }

  const shareTargets = await prisma.$transaction(
    async (tx) => {
      await lockUsers([userId], tx);
      const { count: createdCount } = await tx.friendship.createMany({
        data: [{ userId, friendId }],
        skipDuplicates: true,
      });
      if (!createdCount || !sharesFriendsOnlyItems) return [];

      const shareTargets = await getShareTargetsOfFriendsOnlyItems(userId, tx);
      await upsertRecipeShares(
        {
          ownerUserId: userId,
          recipientUserIds: [friendId],
          targets: shareTargets,
          canEdit: false,
          keepEditAccess: true,
        },
        tx,
      );
      return shareTargets;
    },
    {
      timeout: 30000,
    },
  );

  if (shareTargets.length) {
    broadcastRecipeSharesUpdated([
      { ownerUserId: userId, recipientUserId: friendId },
    ]);
  }
  for (const subscriberId of [userId, friendId]) {
    broadcastWSEventIgnoringErrors(
      subscriberId,
      WSBroadcastEventType.FriendshipsUpdated,
      {},
    );
  }

  return "Created";
};
