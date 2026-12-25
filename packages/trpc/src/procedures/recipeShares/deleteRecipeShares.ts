import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { deleteRecipeSharesAndMarkForResync } from "@recipesage/util/server/db";
import { deleteFriendsOnlyItemsWithoutShares } from "../users/deleteFriendsOnlyItemsWithoutShares";
import { broadcastRecipeSharesUpdated } from "@recipesage/util/server/general";

export const deleteRecipeShares = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipeShares/deleteRecipeShares",
      tags: ["recipeShares"],
      summary:
        "Stop sharing recipes with a friend, or stop receiving recipes a friend shares with the caller",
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
    const deletedShares = await prisma.$transaction(
      async (tx) => {
        const deletedShares = await deleteRecipeSharesAndMarkForResync(
          {
            id: {
              in: input.ids,
            },
            OR: [
              {
                ownerUserId: ctx.session.userId,
              },
              {
                recipientUserId: ctx.session.userId,
              },
            ],
          },
          tx,
        );
        await deleteFriendsOnlyItemsWithoutShares(
          {
            userId: ctx.session.userId,
            targets: deletedShares.filter(
              ({ ownerUserId }) => ownerUserId === ctx.session.userId,
            ),
          },
          tx,
        );
        return deletedShares;
      },
      {
        timeout: 30000,
      },
    );

    if (!deletedShares.length) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Share not found",
      });
    }

    broadcastRecipeSharesUpdated(deletedShares);

    return "Deleted";
  });
