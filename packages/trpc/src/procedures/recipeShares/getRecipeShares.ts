import {
  prisma,
  recipeShareSummary,
  recipeShareSummarySchema,
} from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { getFriendOfUserWhere } from "@recipesage/util/server/db";

export const getRecipeShares = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/recipeShares/getRecipeShares",
      tags: ["recipeShares"],
      summary:
        "Get the recipes the caller shares with one other user, and the recipes that user shares with the caller",
      protect: true,
    },
  })
  .input(
    z.object({
      userId: z.uuid(),
    }),
  )
  .output(
    z.object({
      sharedByMe: z.array(recipeShareSummarySchema),
      sharedWithMe: z.array(recipeShareSummarySchema),
    }),
  )
  .query(async ({ ctx, input }) => {
    const [sharedByMe, sharedWithMe] = await Promise.all([
      prisma.recipeShare.findMany({
        where: {
          ownerUserId: ctx.session.userId,
          recipientUserId: input.userId,
        },
        ...recipeShareSummary,
        orderBy: [{ type: "asc" }, { createdAt: "asc" }],
      }),
      prisma.recipeShare.findMany({
        where: {
          ownerUserId: input.userId,
          recipientUserId: ctx.session.userId,
          ownerUser: getFriendOfUserWhere(ctx.session.userId),
        },
        ...recipeShareSummary,
        orderBy: [{ type: "asc" }, { createdAt: "asc" }],
      }),
    ]);

    return {
      sharedByMe,
      sharedWithMe,
    };
  });
