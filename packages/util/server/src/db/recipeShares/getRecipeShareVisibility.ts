import { Prisma, prisma, RecipeShareType } from "@recipesage/prisma";
import { getFriendOfUserWhere } from "../friendships/getFriendOfUserWhere";
import type { RecipeVisibility } from "../recipeFilters/resolveRecipeVisibility";

export const getRecipeShareVisibility = async (args: {
  tx?: Prisma.TransactionClient;
  recipientUserId: string;
  ownerUserIds?: string[];
  onlyEditable?: boolean;
}): Promise<RecipeVisibility> => {
  const { tx = prisma, recipientUserId, ownerUserIds, onlyEditable } = args;

  const recipeShares = await tx.recipeShare.findMany({
    where: {
      recipientUserId,
      ownerUserId: ownerUserIds ? { in: ownerUserIds } : undefined,
      ownerUser: getFriendOfUserWhere(recipientUserId),
      canEdit: onlyEditable ? true : undefined,
    },
    select: {
      ownerUserId: true,
      type: true,
      recipeId: true,
      labelId: true,
    },
  });

  const allRecipesUserIds = new Set(
    recipeShares
      .filter((recipeShare) => recipeShare.type === RecipeShareType.ALL_RECIPES)
      .map((recipeShare) => recipeShare.ownerUserId),
  );

  const partialSharesByUserId = new Map<
    string,
    RecipeVisibility["partialShares"][number]
  >();
  for (const { ownerUserId, recipeId, labelId } of recipeShares) {
    if (allRecipesUserIds.has(ownerUserId)) continue;

    const partialShare = partialSharesByUserId.get(ownerUserId) ?? {
      userId: ownerUserId,
      labelIds: [],
      recipeIds: [],
    };
    if (labelId) partialShare.labelIds.push(labelId);
    if (recipeId) partialShare.recipeIds.push(recipeId);
    partialSharesByUserId.set(ownerUserId, partialShare);
  }

  return {
    allRecipesUserIds: [...allRecipesUserIds],
    partialShares: [...partialSharesByUserId.values()],
  };
};
