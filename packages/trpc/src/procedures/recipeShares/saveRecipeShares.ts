import {
  prisma,
  RecipeShareType,
  type PrismaTransactionClient,
} from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  getFriendshipIds,
  getRecipesOfSharesWhere,
  lockRecipes,
  lockRecipeShares,
  lockUsers,
  markRecipesVisibleToUserForResync,
} from "@recipesage/util/server/db";
import { broadcastRecipeSharesUpdated } from "@recipesage/util/server/general";

const shareTargetSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal(RecipeShareType.ALL_RECIPES),
  }),
  z.object({
    type: z.literal(RecipeShareType.LABEL),
    labelId: z.uuid(),
  }),
  z.object({
    type: z.literal(RecipeShareType.RECIPE),
    recipeId: z.uuid(),
  }),
]);

type ShareTarget = z.infer<typeof shareTargetSchema>;

const getTargetColumns = (target: ShareTarget) => ({
  type: target.type,
  recipeId: target.type === RecipeShareType.RECIPE ? target.recipeId : null,
  labelId: target.type === RecipeShareType.LABEL ? target.labelId : null,
});

type TargetColumns = ReturnType<typeof getTargetColumns>;

const getTargetKey = (target: TargetColumns) =>
  target.recipeId ?? target.labelId ?? target.type;

const assertTargetsOwned = async (
  targets: TargetColumns[],
  userId: string,
  tx: PrismaTransactionClient,
) => {
  const labelIds = targets.flatMap((target) => target.labelId ?? []);
  const ownedLabelCount = await tx.label.count({
    where: {
      id: {
        in: labelIds,
      },
      userId,
    },
  });
  if (ownedLabelCount !== labelIds.length) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Label not found",
    });
  }

  const recipeIds = targets.flatMap((target) => target.recipeId ?? []);
  const ownedRecipeCount = await tx.recipe.count({
    where: {
      id: {
        in: recipeIds,
      },
      userId,
    },
  });
  if (ownedRecipeCount !== recipeIds.length) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Recipe not found",
    });
  }
};

export const saveRecipeShares = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipeShares/saveRecipeShares",
      tags: ["recipeShares"],
      summary:
        "Share recipes, labels, or all of the caller's recipes with friends, or change whether friends can edit them",
      protect: true,
    },
  })
  .input(
    z.object({
      recipientUserIds: z
        .array(z.uuid())
        .min(1)
        .max(500)
        .describe(
          "Friends of the caller, or users who did not accept the caller's friend request yet. Those users get access when they accept.",
        ),
      targets: z.array(shareTargetSchema).min(1).max(500),
      canEdit: z.boolean(),
      keepEditAccess: z
        .boolean()
        .default(false)
        .describe(
          "Leave shares that already allow editing as they are when canEdit is false",
        ),
    }),
  )
  .output(z.string())
  .mutation(async ({ ctx, input }): Promise<string> => {
    const { canEdit, keepEditAccess } = input;
    const ownerUserId = ctx.session.userId;
    const recipientUserIds = [...new Set(input.recipientUserIds)];

    const allTargets = input.targets.map(getTargetColumns);
    const allRecipesTarget = allTargets.find(
      (target) => target.type === RecipeShareType.ALL_RECIPES,
    );
    const targets = allRecipesTarget
      ? [allRecipesTarget]
      : [
          ...new Map(
            allTargets.map((target) => [getTargetKey(target), target]),
          ).values(),
        ];

    await prisma.$transaction(
      async (tx) => {
        await lockUsers([ownerUserId], tx);
        await assertTargetsOwned(targets, ownerUserId, tx);

        const { friends, outgoingRequests } = await getFriendshipIds(
          ownerUserId,
          tx,
        );
        const allowedUserIds = new Set([...friends, ...outgoingRequests]);
        if (recipientUserIds.some((userId) => !allowedUserIds.has(userId))) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "You can only share recipes with your friends",
          });
        }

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
              .map((share) => [getTargetKey(share), share]),
          );

          const allRecipesShare = sharesByKey.get(RecipeShareType.ALL_RECIPES);
          const isCoveredByAllRecipes =
            !allRecipesTarget &&
            !!allRecipesShare &&
            (allRecipesShare.canEdit || !canEdit);
          const changedTargets = targets.filter((target) => {
            const share = sharesByKey.get(getTargetKey(target));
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
                (target) => sharesByKey.get(getTargetKey(target))?.id ?? [],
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
              .filter((target) => !sharesByKey.has(getTargetKey(target)))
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
      },
      {
        timeout: 30000,
      },
    );

    broadcastRecipeSharesUpdated(
      recipientUserIds.map((recipientUserId) => ({
        ownerUserId,
        recipientUserId,
      })),
    );

    return "Saved";
  });
