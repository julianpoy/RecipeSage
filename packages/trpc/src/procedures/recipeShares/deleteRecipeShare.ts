import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { removeLostRecipeAccess } from "@recipesage/util/server/db";
import {
  WSBroadcastEventType,
  broadcastWSEventIgnoringErrors,
} from "@recipesage/util/server/general";

export const deleteRecipeShare = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipeShares/deleteRecipeShare",
      tags: ["recipeShares"],
      summary:
        "Stop sharing recipes with a friend, or leave recipes a friend shared with the caller",
      protect: true,
    },
  })
  .input(
    z.object({
      id: z.uuid(),
    }),
  )
  .output(z.string())
  .mutation(async ({ ctx, input }): Promise<string> => {
    const recipeShare = await prisma.recipeShare.findUnique({
      where: {
        id: input.id,
        OR: [
          {
            ownerUserId: ctx.session.userId,
          },
          {
            recipientUserId: ctx.session.userId,
          },
        ],
      },
    });

    if (!recipeShare) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Share not found",
      });
    }

    const { ownerUserId, recipientUserId } = recipeShare;

    await prisma.$transaction(
      async (tx) => {
        await tx.recipeShare.deleteMany({
          where: {
            id: recipeShare.id,
          },
        });

        await removeLostRecipeAccess(
          {
            ownerUserId,
            recipientUserIds: [recipientUserId],
          },
          tx,
        );
      },
      {
        timeout: 30000,
      },
    );

    for (const subscriberId of [ownerUserId, recipientUserId]) {
      broadcastWSEventIgnoringErrors(
        subscriberId,
        WSBroadcastEventType.RecipeSharesUpdated,
        {},
      );
    }

    return "Deleted";
  });
