import type { PrismaTransactionClient } from "@recipesage/prisma";
import {
  deleteRecipeSharesAndMarkForResync,
  getFriendshipIds,
  getRecipeShareTargetKey,
  upsertRecipeShares,
  type RecipeShareTargetColumns,
} from "@recipesage/util/server/db";

// TODO(old-apps): Remove together with updateMyProfile
export const updateSharesOfFriendsOnlyItems = async (
  {
    userId,
    previousTargets,
    currentTargets,
  }: {
    userId: string;
    previousTargets: RecipeShareTargetColumns[];
    currentTargets: RecipeShareTargetColumns[];
  },
  tx: PrismaTransactionClient,
): Promise<{ ownerUserId: string; recipientUserId: string }[]> => {
  const previousKeys = new Set(previousTargets.map(getRecipeShareTargetKey));
  const currentKeys = new Set(currentTargets.map(getRecipeShareTargetKey));
  const addedTargets = currentTargets.filter(
    (target) => !previousKeys.has(getRecipeShareTargetKey(target)),
  );
  const removedTargets = previousTargets.filter(
    (target) => !currentKeys.has(getRecipeShareTargetKey(target)),
  );

  const deletedShares = removedTargets.length
    ? await deleteRecipeSharesAndMarkForResync(
        {
          ownerUserId: userId,
          canEdit: false,
          OR: removedTargets,
        },
        tx,
      )
    : [];
  if (!addedTargets.length) return deletedShares;

  const { friends, outgoingRequests } = await getFriendshipIds(userId, tx);
  const recipientUserIds = [...friends, ...outgoingRequests];
  await upsertRecipeShares(
    {
      ownerUserId: userId,
      recipientUserIds,
      targets: addedTargets,
      canEdit: false,
      keepEditAccess: true,
    },
    tx,
  );

  return [
    ...deletedShares,
    ...recipientUserIds.map((recipientUserId) => ({
      ownerUserId: userId,
      recipientUserId,
    })),
  ];
};
