import {
  RecipeShareType,
  type PrismaTransactionClient,
} from "@recipesage/prisma";
import type { RecipeShareTargetColumns } from "./RecipeShareTargetColumns";
import { getRecipeShareTargetKey } from "./getRecipeShareTargetKey";
import { getRecipesOfSharesWhere } from "./getRecipesOfSharesWhere";
import { lockRecipes } from "./lockRecipes";
import { lockRecipeShares } from "./lockRecipeShares";
import { markRecipesForResync } from "./markRecipesForResync";
import { recipeVisibilityToPrismaWhere } from "./recipeVisibilityToPrismaWhere";
import { resolveRecipeVisibility } from "./resolveRecipeVisibility";

export const upsertRecipeShares = async (
  {
    ownerUserId,
    recipientUserIds,
    targets,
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
  if (!recipientUserIds.length || !targets.length) return;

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

  const targetKeys = new Set(targets.map(getRecipeShareTargetKey));
  const changedShares = existingShares.filter(
    (share) =>
      targetKeys.has(getRecipeShareTargetKey(share)) &&
      share.canEdit !== canEdit &&
      !(share.canEdit && keepEditAccess),
  );
  await tx.recipeShare.updateMany({
    where: {
      id: {
        in: changedShares.map((share) => share.id),
      },
    },
    data: {
      canEdit,
    },
  });

  const { count: createdCount } = await tx.recipeShare.createMany({
    data: recipientUserIds.flatMap((recipientUserId) =>
      targets.map((target) => ({
        ...target,
        ownerUserId,
        recipientUserId,
        canEdit,
      })),
    ),
    skipDuplicates: true,
  });
  if (!changedShares.length && !createdCount) return;

  const wasSharingAllRecipes = existingShares.some(
    ({ type }) => type === RecipeShareType.ALL_RECIPES,
  );
  const alreadyVisibleFilters = [
    ...(existingShares.length ? [getRecipesOfSharesWhere(existingShares)] : []),
    ...recipeVisibilityToPrismaWhere(
      await resolveRecipeVisibility({
        tx,
        userIds: [ownerUserId],
      }),
    ),
  ];
  if (!alreadyVisibleFilters.length) return;

  await markRecipesForResync(
    {
      userId: ownerUserId,
      AND: [
        getRecipesOfSharesWhere(targets),
        wasSharingAllRecipes ? {} : { OR: alreadyVisibleFilters },
      ],
    },
    tx,
  );
};
