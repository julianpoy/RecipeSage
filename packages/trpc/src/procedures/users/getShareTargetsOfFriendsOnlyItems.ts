import {
  RecipeShareType,
  type PrismaTransactionClient,
} from "@recipesage/prisma";
import type { RecipeShareTargetColumns } from "@recipesage/util/server/db";

// TODO(old-apps): Remove together with createFriendship and updateMyProfile
export const getShareTargetsOfFriendsOnlyItems = async (
  userId: string,
  tx: PrismaTransactionClient,
): Promise<RecipeShareTargetColumns[]> => {
  const profileItems = await tx.profileItem.findMany({
    where: {
      userId,
      user: {
        enableProfile: true,
      },
      visibility: "friends-only",
    },
    select: {
      type: true,
      recipeId: true,
      labelId: true,
    },
  });

  return profileItems.flatMap(
    ({ type, recipeId, labelId }): RecipeShareTargetColumns[] => {
      if (type === "recipe" && recipeId) {
        return [{ type: RecipeShareType.RECIPE, recipeId, labelId: null }];
      }
      if (type === "label" && labelId) {
        return [{ type: RecipeShareType.LABEL, recipeId: null, labelId }];
      }
      if (type === "all-recipes") {
        return [
          { type: RecipeShareType.ALL_RECIPES, recipeId: null, labelId: null },
        ];
      }
      return [];
    },
  );
};
