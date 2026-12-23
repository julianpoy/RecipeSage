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
  removeLostRecipeAccess,
} from "@recipesage/util/server/db";
import {
  WSBroadcastEventType,
  broadcastWSEventIgnoringErrors,
} from "@recipesage/util/server/general";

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

const assertTargetOwned = async (
  target: z.infer<typeof shareTargetSchema>,
  userId: string,
  tx: PrismaTransactionClient,
) => {
  if (target.type === RecipeShareType.LABEL) {
    const label = await tx.label.findUnique({
      where: {
        id: target.labelId,
        userId,
      },
      select: {
        id: true,
      },
    });
    if (!label) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Label not found",
      });
    }
  }

  if (target.type === RecipeShareType.RECIPE) {
    const recipe = await tx.recipe.findUnique({
      where: {
        id: target.recipeId,
        userId,
      },
      select: {
        id: true,
      },
    });
    if (!recipe) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Recipe not found",
      });
    }
  }
};

export const saveRecipeShares = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipeShares/saveRecipeShares",
      tags: ["recipeShares"],
      summary:
        "Set which friends can view or edit a recipe, a label, or all of the caller's recipes",
      protect: true,
    },
  })
  .input(
    z.object({
      target: shareTargetSchema,
      recipients: z
        .array(
          z.object({
            userId: z.uuid(),
            accessLevel: z.enum(["none", "viewer", "editor"]),
          }),
        )
        .min(1),
    }),
  )
  .output(z.string())
  .mutation(async ({ ctx, input }): Promise<string> => {
    const { target, recipients } = input;
    const ownerUserId = ctx.session.userId;

    const accessLevelByUserId = new Map(
      recipients.map((recipient) => [recipient.userId, recipient.accessLevel]),
    );
    const userIdsWithAccessLevel = (
      accessLevel: (typeof recipients)[number]["accessLevel"],
    ) =>
      [...accessLevelByUserId]
        .filter(([, level]) => level === accessLevel)
        .map(([userId]) => userId);
    const removedUserIds = userIdsWithAccessLevel("none");

    const targetColumns = {
      type: target.type,
      recipeId: target.type === RecipeShareType.RECIPE ? target.recipeId : null,
      labelId: target.type === RecipeShareType.LABEL ? target.labelId : null,
    };

    await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM "Friendships" WHERE "userId" = ${ownerUserId}::uuid OR "friendId" = ${ownerUserId}::uuid FOR SHARE`;

        await assertTargetOwned(target, ownerUserId, tx);

        const { friends } = await getFriendshipIds(ownerUserId, tx);
        const friendIds = new Set(friends);

        for (const accessLevel of ["viewer", "editor"] as const) {
          const recipientUserIds = userIdsWithAccessLevel(accessLevel);
          if (recipientUserIds.some((userId) => !friendIds.has(userId))) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "You can only share recipes with your friends",
            });
          }

          const existingShares = await tx.recipeShare.findMany({
            where: {
              ...targetColumns,
              ownerUserId,
              recipientUserId: {
                in: recipientUserIds,
              },
            },
            select: {
              recipientUserId: true,
            },
          });
          const existingRecipientUserIds = new Set(
            existingShares.map((recipeShare) => recipeShare.recipientUserId),
          );

          const canEdit = accessLevel === "editor";
          await tx.recipeShare.updateMany({
            where: {
              ...targetColumns,
              ownerUserId,
              recipientUserId: {
                in: recipientUserIds,
              },
            },
            data: {
              canEdit,
            },
          });
          await tx.recipeShare.createMany({
            data: recipientUserIds
              .filter((userId) => !existingRecipientUserIds.has(userId))
              .map((recipientUserId) => ({
                ...targetColumns,
                ownerUserId,
                recipientUserId,
                canEdit,
              })),
          });
        }

        const { count: removedCount } = await tx.recipeShare.deleteMany({
          where: {
            ...targetColumns,
            ownerUserId,
            recipientUserId: {
              in: removedUserIds,
            },
          },
        });
        if (removedCount) {
          await removeLostRecipeAccess(
            {
              ownerUserId,
              recipientUserIds: removedUserIds,
            },
            tx,
          );
        }
      },
      {
        timeout: 30000,
      },
    );

    for (const subscriberId of [ownerUserId, ...accessLevelByUserId.keys()]) {
      broadcastWSEventIgnoringErrors(
        subscriberId,
        WSBroadcastEventType.RecipeSharesUpdated,
        {},
      );
    }

    return "Saved";
  });
