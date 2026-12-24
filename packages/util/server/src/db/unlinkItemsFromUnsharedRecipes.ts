import { Prisma, PrismaTransactionClient } from "@recipesage/prisma";
import { getFriendshipIds } from "./getFriendshipIds";
import { recipeVisibilityToPrismaWhere } from "./recipeVisibilityToPrismaWhere";
import { resolveRecipeVisibility } from "./resolveRecipeVisibility";

export const unlinkItemsFromUnsharedRecipes = async (
  args: {
    ownerUserId: string;
    recipientUserIds: string[];
    recipesWhere: Prisma.RecipeWhereInput;
  },
  tx: PrismaTransactionClient,
) => {
  const { ownerUserId, recipientUserIds, recipesWhere } = args;

  for (const recipientUserId of new Set(recipientUserIds)) {
    const { friends } = await getFriendshipIds(recipientUserId, tx);
    if (!friends.includes(ownerUserId)) continue;

    const visibility = await resolveRecipeVisibility({
      tx,
      userId: recipientUserId,
      userIds: [ownerUserId],
      friendIds: new Set(friends),
    });
    const noLongerVisible = {
      userId: ownerUserId,
      AND: recipesWhere,
      NOT: recipeVisibilityToPrismaWhere(visibility),
    } satisfies Prisma.RecipeWhereInput;
    await tx.mealPlanItem.updateMany({
      where: {
        userId: recipientUserId,
        mealPlan: {
          userId: {
            not: ownerUserId,
          },
        },
        recipe: noLongerVisible,
      },
      data: {
        recipeId: null,
      },
    });
    await tx.shoppingListItem.updateMany({
      where: {
        userId: recipientUserId,
        shoppingList: {
          userId: {
            not: ownerUserId,
          },
        },
        recipe: noLongerVisible,
      },
      data: {
        recipeId: null,
      },
    });
  }
};
