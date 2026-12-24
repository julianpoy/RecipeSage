import {
  RecipeShareType,
  type PrismaTransactionClient,
} from "@recipesage/prisma";
import type { RecipeShareTargetColumns } from "./RecipeShareTargetColumns";
import { getRecipeShareTargetKey } from "./getRecipeShareTargetKey";
import { getRecipesOfSharesWhere } from "./getRecipesOfSharesWhere";
import { lockRecipes } from "./lockRecipes";
import { lockRecipeShares } from "./lockRecipeShares";
import { markRecipesVisibleToUserForResync } from "./markRecipesVisibleToUserForResync";

export const upsertRecipeShares = async (
  {
    ownerUserId,
    recipientUserIds,
    targets: allTargets,
    canEdit,
    keepEditAccess,
  }: {
    ownerUserId: string;
    recipientUserIds: string[];
    targets: RecipeShareTargetColumns[];
    canEdit: boolean;
    keepEditAccess: boolean;
  },
  tx: PrismaTransactionClient,
) => {
  const allRecipesTarget = allTargets.find(
    (target) => target.type === RecipeShareType.ALL_RECIPES,
  );
  const targets = allRecipesTarget
    ? [allRecipesTarget]
    : [
        ...new Map(
          allTargets.map((target) => [getRecipeShareTargetKey(target), target]),
        ).values(),
      ];

  await lockRecipes(
    {
      userId: ownerUserId,
      ...getRecipesOfSharesWhere(targets),
    },
    tx,
  );
  const existingSharesWhere = {
    ownerUserId,
    recipientUserId: {
      in: recipientUserIds,
    },
  };
  await lockRecipeShares(existingSharesWhere, "update", tx);
  const existingShares = await tx.recipeShare.findMany({
    where: existingSharesWhere,
  });

  for (const recipientUserId of recipientUserIds) {
    const sharesByKey = new Map(
      existingShares
        .filter((share) => share.recipientUserId === recipientUserId)
        .map((share) => [getRecipeShareTargetKey(share), share]),
    );

    const allRecipesShare = sharesByKey.get(RecipeShareType.ALL_RECIPES);
    const isCoveredByAllRecipes =
      !allRecipesTarget &&
      !!allRecipesShare &&
      (allRecipesShare.canEdit || !canEdit);
    const changedTargets = targets.filter((target) => {
      const share = sharesByKey.get(getRecipeShareTargetKey(target));
      if (share?.canEdit && !canEdit && keepEditAccess) return false;
      return isCoveredByAllRecipes ? !!share : share?.canEdit !== canEdit;
    });
    if (!changedTargets.length && !allRecipesTarget) continue;

    await markRecipesVisibleToUserForResync(
      {
        ownerUserId,
        userId: recipientUserId,
        recipesWhere: getRecipesOfSharesWhere(changedTargets),
      },
      tx,
    );

    const changedSharesWhere = {
      id: {
        in: changedTargets.flatMap(
          (target) =>
            sharesByKey.get(getRecipeShareTargetKey(target))?.id ?? [],
        ),
      },
    };
    if (isCoveredByAllRecipes) {
      await tx.recipeShare.deleteMany({
        where: changedSharesWhere,
      });
      continue;
    }

    await tx.recipeShare.updateMany({
      where: changedSharesWhere,
      data: {
        canEdit,
      },
    });
    await tx.recipeShare.createMany({
      data: changedTargets
        .filter((target) => !sharesByKey.has(getRecipeShareTargetKey(target)))
        .map((target) => ({
          ...target,
          ownerUserId,
          recipientUserId,
          canEdit,
        })),
    });

    if (allRecipesTarget) {
      await tx.recipeShare.deleteMany({
        where: {
          ownerUserId,
          recipientUserId,
          type: {
            not: RecipeShareType.ALL_RECIPES,
          },
          canEdit: canEdit ? undefined : false,
        },
      });
    }
  }
};
