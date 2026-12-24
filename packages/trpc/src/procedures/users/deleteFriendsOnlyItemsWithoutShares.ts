import type { PrismaTransactionClient } from "@recipesage/prisma";
import type { RecipeShareTargetColumns } from "@recipesage/util/server/db";
import { PROFILE_ITEM_TYPE_BY_SHARE_TYPE } from "./PROFILE_ITEM_TYPE_BY_SHARE_TYPE";

// TODO(old-apps): Remove when the friends-only items are deleted
export const deleteFriendsOnlyItemsWithoutShares = async (
  {
    userId,
    targets,
  }: {
    userId: string;
    targets: RecipeShareTargetColumns[];
  },
  tx: PrismaTransactionClient,
) => {
  for (const { type, recipeId, labelId } of targets) {
    const remainingShareCount = await tx.recipeShare.count({
      where: {
        ownerUserId: userId,
        type,
        recipeId,
        labelId,
      },
    });
    if (remainingShareCount) continue;

    await tx.profileItem.deleteMany({
      where: {
        userId,
        visibility: "friends-only",
        type: PROFILE_ITEM_TYPE_BY_SHARE_TYPE[type],
        recipeId,
        labelId,
      },
    });
  }
};
