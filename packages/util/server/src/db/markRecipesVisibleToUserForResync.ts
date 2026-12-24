import { Prisma, PrismaTransactionClient } from "@recipesage/prisma";
import { getFriendshipIds } from "./getFriendshipIds";
import { markRecipesForResync } from "./markRecipesForResync";
import { recipeVisibilityToPrismaWhere } from "./recipeVisibilityToPrismaWhere";
import { resolveRecipeVisibility } from "./resolveRecipeVisibility";

export const markRecipesVisibleToUserForResync = async (
  args: {
    ownerUserId: string;
    userId: string;
    recipesWhere: Prisma.RecipeWhereInput;
  },
  tx: PrismaTransactionClient,
) => {
  const { ownerUserId, userId, recipesWhere } = args;

  const { friends } = await getFriendshipIds(userId, tx);
  const visibleRecipeFilters = recipeVisibilityToPrismaWhere(
    await resolveRecipeVisibility({
      tx,
      userId,
      userIds: [ownerUserId],
      friendIds: new Set(friends),
    }),
  );
  if (!visibleRecipeFilters.length) return;

  await markRecipesForResync(
    {
      userId: ownerUserId,
      AND: [recipesWhere, { OR: visibleRecipeFilters }],
    },
    tx,
  );
};
