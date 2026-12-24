import { Prisma, PrismaTransactionClient } from "@recipesage/prisma";

export const lockRecipes = async (
  where: Prisma.RecipeWhereInput,
  tx: PrismaTransactionClient,
) => {
  const recipes = await tx.recipe.findMany({
    where,
    select: {
      id: true,
    },
  });
  if (!recipes.length) return;

  const recipeIds = recipes.map((recipe) => recipe.id);
  await tx.$executeRaw`SELECT 1 FROM "Recipes" WHERE id = ANY(${recipeIds}::uuid[]) ORDER BY id FOR NO KEY UPDATE`;
};
