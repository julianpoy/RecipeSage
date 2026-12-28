import { Prisma, prisma, RecipeShareType } from "@recipesage/prisma";
import type { RecipeVisibility } from "../recipeFilters/resolveRecipeVisibility";

export const getRecipeVisibilityFromShares = async (args: {
  tx?: Prisma.TransactionClient;
  recipientUserId: string;
  ownerUserIds?: string[];
}): Promise<RecipeVisibility> => {
  const { tx = prisma, recipientUserId, ownerUserIds } = args;

  const recipeShares = await tx.recipeShare.findMany({
    where: {
      recipientUserId,
      ownerUserId: {
        in: ownerUserIds,
      },
      ownerUser: {
        incomingFriendships: {
          some: {
            userId: recipientUserId,
          },
        },
      },
    },
    select: {
      ownerUserId: true,
      type: true,
      recipeId: true,
      labelId: true,
    },
  });

  const allRecipesUserIds = new Set<string>();
  const partialSharesByUserId = new Map<
    string,
    RecipeVisibility["partialShares"][number]
  >();
  for (const recipeShare of recipeShares) {
    const { ownerUserId, recipeId, labelId } = recipeShare;
    const partialShare = partialSharesByUserId.get(ownerUserId) ?? {
      userId: ownerUserId,
      labelIds: [],
      recipeIds: [],
    };
    partialSharesByUserId.set(ownerUserId, partialShare);

    switch (recipeShare.type) {
      case RecipeShareType.ALL_RECIPES:
        allRecipesUserIds.add(ownerUserId);
        break;
      case RecipeShareType.LABEL:
        if (labelId) partialShare.labelIds.push(labelId);
        break;
      case RecipeShareType.RECIPE:
        if (recipeId) partialShare.recipeIds.push(recipeId);
        break;
      default:
        recipeShare.type satisfies never;
    }
  }

  return {
    allRecipesUserIds: [...allRecipesUserIds],
    partialShares: [...partialSharesByUserId.values()].filter(
      ({ userId }) => !allRecipesUserIds.has(userId),
    ),
  };
};
