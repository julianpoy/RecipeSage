import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { deleteRecipeSharesAndUnlinkItems } from "@recipesage/util/server/db";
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
      (tx) =>
        deleteRecipeSharesAndUnlinkItems(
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
        ),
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
