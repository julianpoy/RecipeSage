import { PrismaTransactionClient } from "@recipesage/prisma";
import { TRPCError } from "@trpc/server";
import { lockRecipesAndGetAccess } from "../db/lockRecipesAndGetAccess";

export const assertRecipesOwnedOrShared = async (
  recipeIds: string[],
  userId: string,
  tx: PrismaTransactionClient,
) => {
  if (!recipeIds.length) return;

  const accessLevelsById = await lockRecipesAndGetAccess(
    {
      userId,
      recipeIds,
    },
    tx,
  );

  if (recipeIds.some((recipeId) => !accessLevelsById.has(recipeId))) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "One or more recipes could not be found",
    });
  }
};
