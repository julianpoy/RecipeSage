import { Prisma } from "@recipesage/prisma";
import { getRecipeShareVisibility } from "./getRecipeShareVisibility";
import { recipeVisibilityToPrismaWhere } from "../recipeFilters/recipeVisibilityToPrismaWhere";

export const getEditableRecipeWhere = async (
  userId: string,
  tx?: Prisma.TransactionClient,
): Promise<Prisma.RecipeWhereInput> => {
  const editableShares = await getRecipeShareVisibility({
    tx,
    recipientUserId: userId,
    onlyEditable: true,
  });

  return {
    OR: [{ userId }, ...recipeVisibilityToPrismaWhere(editableShares)],
  };
};
