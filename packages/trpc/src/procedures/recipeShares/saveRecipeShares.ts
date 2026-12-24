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
  lockUsers,
  upsertRecipeShares,
  type RecipeShareTargetColumns,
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

const getTargetColumns = (target: ShareTarget): RecipeShareTargetColumns => ({
  type: target.type,
  recipeId: target.type === RecipeShareType.RECIPE ? target.recipeId : null,
  labelId: target.type === RecipeShareType.LABEL ? target.labelId : null,
});

const assertTargetsOwned = async (
  targets: RecipeShareTargetColumns[],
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
  if (ownedLabelCount !== new Set(labelIds).size) {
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
  if (ownedRecipeCount !== new Set(recipeIds).size) {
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

    const targets = input.targets.map(getTargetColumns);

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

        await upsertRecipeShares(
          {
            ownerUserId,
            recipientUserIds,
            targets,
            canEdit,
            keepEditAccess,
          },
          tx,
        );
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
