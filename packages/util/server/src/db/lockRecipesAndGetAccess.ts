import {
  Prisma,
  PrismaTransactionClient,
  type RecipeAccessLevel,
} from "@recipesage/prisma";
import { getRecipeAccessLevelsById } from "./getRecipeAccessLevelsById";
import { lockRecipes } from "./lockRecipes";
import { lockRecipeShares } from "./lockRecipeShares";

export const lockRecipesAndGetAccess = async (
  args: {
    userId: string;
    recipeIds: string[];
    alsoLockWhere?: Prisma.RecipeWhereInput;
  },
  tx: PrismaTransactionClient,
): Promise<Map<string, RecipeAccessLevel>> => {
  const { userId, recipeIds, alsoLockWhere } = args;
  const recipesWhere = {
    id: {
      in: recipeIds,
    },
  };

  await lockRecipes(
    alsoLockWhere ? { OR: [recipesWhere, alsoLockWhere] } : recipesWhere,
    tx,
  );
  await lockRecipeShares(
    {
      recipientUserId: userId,
      ownerUser: {
        recipes: {
          some: recipesWhere,
        },
      },
    },
    "share",
    tx,
  );

  return getRecipeAccessLevelsById(userId, recipeIds, tx);
};
