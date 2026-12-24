import { Prisma, prisma, type RecipeAccessLevel } from "@recipesage/prisma";
import { getRecipeAccessLevelsById } from "./getRecipeAccessLevelsById";

export const getAccessToRecipe = async (
  userId: string,
  recipeId: string,
  tx: Prisma.TransactionClient = prisma,
): Promise<RecipeAccessLevel> => {
  const accessLevelsById = await getRecipeAccessLevelsById(
    userId,
    [recipeId],
    tx,
  );
  return accessLevelsById.get(recipeId) ?? "none";
};
