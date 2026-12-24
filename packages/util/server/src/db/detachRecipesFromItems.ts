import { Prisma, PrismaTransactionClient } from "@recipesage/prisma";

export const detachRecipesFromItems = async (
  recipesWhere: Prisma.RecipeWhereInput,
  tx: PrismaTransactionClient,
) => {
  await tx.mealPlanItem.updateMany({
    where: {
      recipe: recipesWhere,
    },
    data: {
      recipeId: null,
    },
  });
  await tx.shoppingListItem.updateMany({
    where: {
      recipe: recipesWhere,
    },
    data: {
      recipeId: null,
    },
  });
};
