import { Prisma, prisma } from "@recipesage/prisma";
import { getRecipeShareVisibility } from "./getRecipeShareVisibility";
import { recipeVisibilityToPrismaWhere } from "./recipeVisibilityToPrismaWhere";

export const getSharedRecipeIds = async (
  userId: string,
  recipeIds: string[],
  tx: Prisma.TransactionClient = prisma,
): Promise<Set<string>> => {
  if (!recipeIds.length) return new Set();

  const shareFilters = recipeVisibilityToPrismaWhere(
    await getRecipeShareVisibility({
      tx,
      recipientUserId: userId,
    }),
  );
  if (!shareFilters.length) return new Set();

  const recipes = await tx.recipe.findMany({
    where: {
      id: {
        in: recipeIds,
      },
      OR: shareFilters,
    },
    select: {
      id: true,
    },
  });

  return new Set(recipes.map((recipe) => recipe.id));
};
