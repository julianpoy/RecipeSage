import { Prisma, PrismaTransactionClient } from "@recipesage/prisma";

const LOCK_SQL = {
  share: Prisma.sql`FOR SHARE`,
  update: Prisma.sql`FOR UPDATE`,
};

export const lockRecipeShares = async (
  where: Prisma.RecipeShareWhereInput,
  lockType: keyof typeof LOCK_SQL,
  tx: PrismaTransactionClient,
) => {
  const recipeShares = await tx.recipeShare.findMany({
    where,
    select: {
      id: true,
    },
  });
  if (!recipeShares.length) return;

  const recipeShareIds = recipeShares.map((recipeShare) => recipeShare.id);
  await tx.$executeRaw`SELECT 1 FROM "RecipeShares" WHERE id = ANY(${recipeShareIds}::uuid[]) ORDER BY id ${LOCK_SQL[lockType]}`;
};
