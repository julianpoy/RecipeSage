import { Prisma, prisma } from "@recipesage/prisma";
import { getRecipeAccessLevelsById } from "./getRecipeAccessLevelsById";

export const getSharedRecipeIds = async (
  userId: string,
  recipeIds: string[],
  tx: Prisma.TransactionClient = prisma,
): Promise<Set<string>> => {
  const accessLevelsById = await getRecipeAccessLevelsById(
    userId,
    recipeIds,
    tx,
  );

  return new Set(
    [...accessLevelsById]
      .filter(([, accessLevel]) => accessLevel !== "owner")
      .map(([recipeId]) => recipeId),
  );
};
