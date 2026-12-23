import { Prisma, PrismaTransactionClient } from "@recipesage/prisma";

export const detachRecipesFromOtherUsersItems = async (
  ownerUserId: string,
  recipesWhere: Prisma.RecipeWhereInput,
  tx: PrismaTransactionClient,
) => {
  const where = {
    userId: {
      not: ownerUserId,
    },
    recipe: {
      ...recipesWhere,
      userId: ownerUserId,
    },
  };

  await tx.mealPlanItem.updateMany({
    where,
    data: {
      recipeId: null,
    },
  });
  await tx.shoppingListItem.updateMany({
    where,
    data: {
      recipeId: null,
    },
  });
};
