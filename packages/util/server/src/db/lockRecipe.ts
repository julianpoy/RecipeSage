import { PrismaTransactionClient } from "@recipesage/prisma";

export const lockRecipe = async (
  recipeId: string,
  tx: PrismaTransactionClient,
) => {
  await tx.$executeRaw`SELECT 1 FROM "Recipes" WHERE id = ${recipeId}::uuid FOR NO KEY UPDATE`;
};
