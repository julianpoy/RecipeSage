import {
  RecipeShareType,
  type PrismaTransactionClient,
  type RecipeShare,
} from "@recipesage/prisma";

type ShareTarget = Pick<RecipeShare, "type" | "recipeId" | "labelId">;

export const getShareTargetsOfFriendsOnlyItems = async (
  userId: string,
  tx: PrismaTransactionClient,
): Promise<ShareTarget[]> => {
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

  return profileItems.flatMap(({ type, recipeId, labelId }): ShareTarget[] => {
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
  });
};
