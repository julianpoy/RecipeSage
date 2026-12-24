import { Prisma, PrismaTransactionClient } from "@recipesage/prisma";
import { getRecipesOfSharesWhere } from "./getRecipesOfSharesWhere";
import { lockRecipes } from "./lockRecipes";
import { lockRecipeShares } from "./lockRecipeShares";
import { lockUsers } from "./lockUsers";
import { markRecipesVisibleToUserForResync } from "./markRecipesVisibleToUserForResync";
import { unlinkItemsFromUnsharedRecipes } from "./unlinkItemsFromUnsharedRecipes";

export const deleteRecipeSharesAndUnlinkItems = async (
  where: Prisma.RecipeShareWhereInput,
  tx: PrismaTransactionClient,
) => {
  const owners = await tx.recipeShare.findMany({
    where,
    select: {
      ownerUserId: true,
    },
    distinct: ["ownerUserId"],
  });
  await lockUsers(
    owners.map(({ ownerUserId }) => ownerUserId),
    tx,
  );

  const recipeShares = await tx.recipeShare.findMany({
    where,
  });
  if (!recipeShares.length) return [];

  const recipeSharesWhere = {
    id: {
      in: recipeShares.map((recipeShare) => recipeShare.id),
    },
  };

  const sharesByOwner = Map.groupBy(
    recipeShares,
    ({ ownerUserId }) => ownerUserId,
  );
  await lockRecipes(
    {
      OR: [...sharesByOwner].map(([userId, shares]) => ({
        userId,
        ...getRecipesOfSharesWhere(shares),
      })),
    },
    tx,
  );
  await lockRecipeShares(recipeSharesWhere, "update", tx);
  await tx.recipeShare.deleteMany({
    where: recipeSharesWhere,
  });

  const sharesByOwnerAndRecipient = Map.groupBy(
    recipeShares,
    ({ ownerUserId, recipientUserId }) => `${ownerUserId}:${recipientUserId}`,
  );
  for (const shares of sharesByOwnerAndRecipient.values()) {
    const { ownerUserId, recipientUserId } = shares[0];
    const recipesWhere = getRecipesOfSharesWhere(shares);

    await unlinkItemsFromUnsharedRecipes(
      {
        ownerUserId,
        recipientUserIds: [recipientUserId],
        recipesWhere,
      },
      tx,
    );
    await markRecipesVisibleToUserForResync(
      {
        ownerUserId,
        userId: recipientUserId,
        recipesWhere,
      },
      tx,
    );
  }

  return recipeShares;
};
