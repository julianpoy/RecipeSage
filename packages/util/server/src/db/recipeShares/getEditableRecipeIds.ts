import type { PrismaTransactionClient } from "@recipesage/prisma";
import { getRecipeAccessLevelsById } from "./getRecipeAccessLevelsById";

export const getEditableRecipeIds = async (
  userId: string,
  recipeIds: string[],
  tx: PrismaTransactionClient,
): Promise<string[]> => {
  const accessLevelsById = await getRecipeAccessLevelsById(
    userId,
    recipeIds,
    tx,
  );
  return recipeIds.filter((recipeId) => {
    const accessLevel = accessLevelsById.get(recipeId);
    return accessLevel === "owner" || accessLevel === "editor";
  });
};
