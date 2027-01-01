import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { broadcastRecipeSharesUpdated } from "@recipesage/util/server/general";
import { PROFILE_ITEM_TYPE_BY_SHARE_TYPE } from "../users/PROFILE_ITEM_TYPE_BY_SHARE_TYPE";

export const deleteRecipeShares = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipeShares/deleteRecipeShares",
      tags: ["recipeShares"],
      summary: "End shares that you created or received",
      protect: true,
    },
  })
  .input(
    z.object({
      ids: z.array(z.uuid()).min(1).max(1000),
    }),
  )
  .output(z.string())
  .mutation(async ({ ctx, input }): Promise<string> => {
    const { userId } = ctx.session;

    const endedShares = await prisma.$transaction(
      async (tx) => {
        const endedShares = await tx.recipeShare.findMany({
          where: {
            id: {
              in: input.ids,
            },
            OR: [
              {
                ownerUserId: userId,
              },
              {
                recipientUserId: userId,
              },
            ],
          },
        });
        await tx.recipeShare.deleteMany({
          where: {
            id: {
              in: endedShares.map((recipeShare) => recipeShare.id),
            },
          },
        });

        for (const { ownerUserId, type, recipeId, labelId } of endedShares) {
          if (ownerUserId !== userId) continue;

          const target = { recipeId, labelId };
          const remainingShareCount = await tx.recipeShare.count({
            where: {
              ownerUserId,
              type,
              ...target,
            },
          });
          if (remainingShareCount) continue;

          await tx.profileItem.deleteMany({
            where: {
              userId,
              visibility: "friends-only",
              type: PROFILE_ITEM_TYPE_BY_SHARE_TYPE[type],
              ...target,
            },
          });
        }

        return endedShares;
      },
      {
        timeout: 30000,
      },
    );

    if (!endedShares.length) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Share not found",
      });
    }

    broadcastRecipeSharesUpdated(endedShares);

    return "Deleted";
  });
