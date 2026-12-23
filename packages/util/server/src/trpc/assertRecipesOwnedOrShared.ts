import { prisma, Prisma } from "@recipesage/prisma";
import { TRPCError } from "@trpc/server";
import { getSharedRecipeIds } from "../db/getSharedRecipeIds";

export const assertRecipesOwnedOrShared = async (
  recipeIds: string[],
  userId: string,
  tx: Prisma.TransactionClient = prisma,
) => {
  if (!recipeIds.length) return;

  const ownedRecipes = await tx.recipe.findMany({
    where: {
      id: {
        in: recipeIds,
      },
      userId,
    },
    select: {
      id: true,
    },
  });
  const ownedRecipeIds = new Set(ownedRecipes.map((recipe) => recipe.id));

  const otherRecipeIds = recipeIds.filter((id) => !ownedRecipeIds.has(id));
  const sharedRecipeIds = await getSharedRecipeIds(userId, otherRecipeIds, tx);

  if (otherRecipeIds.some((id) => !sharedRecipeIds.has(id))) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "One or more recipes could not be found",
    });
  }
};
