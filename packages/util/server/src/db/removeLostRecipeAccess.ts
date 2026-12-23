import { Prisma, PrismaTransactionClient } from "@recipesage/prisma";
import { getFriendshipIds } from "./getFriendshipIds";
import { getRecipeShareVisibility } from "./getRecipeShareVisibility";
import { markRecipesForResync } from "./markRecipesForResync";
import { recipeVisibilityToPrismaWhere } from "./recipeVisibilityToPrismaWhere";
import {
  resolveRecipeVisibility,
  type RecipeVisibility,
} from "./resolveRecipeVisibility";

export const removeLostRecipeAccess = async (
  args: {
    ownerUserId: string;
    recipientUserIds: string[];
    recipeIds?: string[];
  },
  tx: PrismaTransactionClient,
) => {
  const { ownerUserId, recipientUserIds, recipeIds } = args;

  const recipesOutside = (visibility: RecipeVisibility) =>
    ({
      userId: ownerUserId,
      id: recipeIds ? { in: recipeIds } : undefined,
      NOT: recipeVisibilityToPrismaWhere(visibility),
    }) satisfies Prisma.RecipeWhereInput;

  for (const recipientUserId of new Set(recipientUserIds)) {
    const noLongerShared = recipesOutside(
      await getRecipeShareVisibility({
        tx,
        recipientUserId,
        ownerUserIds: [ownerUserId],
      }),
    );

    await markRecipesForResync(
      {
        ...noLongerShared,
        OR: [
          {
            recipeLabels: {
              some: {
                label: {
                  userId: recipientUserId,
                },
              },
            },
          },
          {
            recipePersonalDetails: {
              some: {
                userId: recipientUserId,
              },
            },
          },
        ],
      },
      tx,
    );
    await tx.recipeLabel.deleteMany({
      where: {
        label: {
          userId: recipientUserId,
        },
        recipe: noLongerShared,
      },
    });
    await tx.recipePersonalDetails.deleteMany({
      where: {
        userId: recipientUserId,
        recipe: noLongerShared,
      },
    });

    const { friends } = await getFriendshipIds(recipientUserId, tx);
    const noLongerVisible = recipesOutside(
      await resolveRecipeVisibility({
        tx,
        userId: recipientUserId,
        userIds: [ownerUserId],
        friendIds: new Set(friends),
      }),
    );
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
