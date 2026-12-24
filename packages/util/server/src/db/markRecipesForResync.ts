import { Prisma, PrismaTransactionClient } from "@recipesage/prisma";
import { lockRecipes } from "./lockRecipes";

export const markRecipesForResync = async (
  where: Prisma.RecipeWhereInput,
  tx: PrismaTransactionClient,
) => {
  await lockRecipes(where, tx);
  await tx.recipe.updateMany({
    where,
    data: {
      syncUpdatedAt: new Date(),
    },
  });
};
