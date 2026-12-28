import { Prisma, PrismaTransactionClient } from "@recipesage/prisma";

export const markRecipesForResync = async (
  where: Prisma.RecipeWhereInput,
  tx: PrismaTransactionClient,
) => {
  await tx.recipe.updateMany({
    where,
    data: {
      syncUpdatedAt: new Date(),
    },
  });
};
