import {
  RecipeShareAccessLevel,
  type PrismaTransactionClient,
} from "@recipesage/prisma";

import { getShareTargetsOfFriendsOnlyItems } from "./getShareTargetsOfFriendsOnlyItems";

export const shareFriendsOnlyItemsOfNewFriends = async (
  userId: string,
  friendId: string,
  tx: PrismaTransactionClient,
) => {
  const friendships = await tx.friendship.findMany({
    where: {
      OR: [
        {
          userId,
          friendId,
        },
        {
          userId: friendId,
          friendId: userId,
        },
      ],
    },
  });
  if (friendships.length < 2) return [];

  const addedShares = [];
  for (const friendship of friendships) {
    if (!friendship.sharesFriendsOnlyItems) continue;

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
};
