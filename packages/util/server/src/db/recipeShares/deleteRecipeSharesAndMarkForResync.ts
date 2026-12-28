import { Prisma, PrismaTransactionClient } from "@recipesage/prisma";
import { getRecipesOfSharesWhere } from "./getRecipesOfSharesWhere";
import { markRecipesVisibleToUserForResync } from "./markRecipesVisibleToUserForResync";

export const deleteRecipeSharesAndMarkForResync = async (
  where: Prisma.RecipeShareWhereInput,
  tx: PrismaTransactionClient,
) => {
  const recipeShares = await tx.recipeShare.findMany({
    where,
  });
  if (!recipeShares.length) return [];

  await tx.recipeShare.deleteMany({
    where: {
      id: {
        in: recipeShares.map((recipeShare) => recipeShare.id),
      },
    },
  });

  const sharesByOwnerAndRecipient = Map.groupBy(
    recipeShares,
    ({ ownerUserId, recipientUserId }) => `${ownerUserId}:${recipientUserId}`,
  );
  for (const shares of sharesByOwnerAndRecipient.values()) {
    const { ownerUserId, recipientUserId } = shares[0];
    await markRecipesVisibleToUserForResync(
      {
        ownerUserId,
        userId: recipientUserId,
        recipesWhere: getRecipesOfSharesWhere(shares),
      },
      tx,
    );
  }

  return recipeShares;
};
