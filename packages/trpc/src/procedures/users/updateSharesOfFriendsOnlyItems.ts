import type { PrismaTransactionClient } from "@recipesage/prisma";
import {
  deleteRecipeSharesAndUnlinkItems,
  getFriendshipIds,
  getRecipeShareTargetKey,
  upsertRecipeShares,
  type RecipeShareTargetColumns,
} from "@recipesage/util/server/db";

export const updateSharesOfFriendsOnlyItems = async (
  {
    userId,
    previousItems,
    currentItems,
  }: {
    userId: string;
    previousItems: RecipeShareTargetColumns[];
    currentItems: RecipeShareTargetColumns[];
  },
  tx: PrismaTransactionClient,
): Promise<{ ownerUserId: string; recipientUserId: string }[]> => {
  const previousKeys = new Set(previousItems.map(getRecipeShareTargetKey));
  const currentKeys = new Set(currentItems.map(getRecipeShareTargetKey));
  const addedItems = currentItems.filter(
    (item) => !previousKeys.has(getRecipeShareTargetKey(item)),
  );
  const removedItems = previousItems.filter(
    (item) => !currentKeys.has(getRecipeShareTargetKey(item)),
  );

  const deletedShares = removedItems.length
    ? await deleteRecipeSharesAndUnlinkItems(
        {
          ownerUserId: userId,
          canEdit: false,
          OR: removedItems,
        },
        tx,
      )
    : [];
  if (!addedItems.length) return deletedShares;

  const { friends } = await getFriendshipIds(userId, tx);
  await upsertRecipeShares(
    {
      ownerUserId: userId,
      recipientUserIds: friends,
      targets: addedItems,
      canEdit: false,
      keepEditAccess: true,
    },
    tx,
  );

  return [
    ...deletedShares,
    ...friends.map((recipientUserId) => ({
      ownerUserId: userId,
      recipientUserId,
    })),
  ];
};
