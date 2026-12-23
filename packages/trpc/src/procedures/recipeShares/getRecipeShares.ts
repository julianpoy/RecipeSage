import {
  prisma,
  recipeShareSummary,
  recipeShareSummarySchema,
} from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";

export const getRecipeShares = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/recipeShares/getRecipeShares",
      tags: ["recipeShares"],
      summary:
        "Get the recipes the caller shares with friends, and the recipes friends share with the caller",
      protect: true,
    },
  })
  .output(
    z.object({
      sharedByMe: z.array(recipeShareSummarySchema),
      sharedWithMe: z.array(recipeShareSummarySchema),
    }),
  )
  .query(async ({ ctx }) => {
    const [sharedByMe, sharedWithMe] = await Promise.all([
      prisma.recipeShare.findMany({
        where: {
          ownerUserId: ctx.session.userId,
        },
        ...recipeShareSummary,
        orderBy: {
          createdAt: "asc",
        },
      }),
      prisma.recipeShare.findMany({
        where: {
          recipientUserId: ctx.session.userId,
        },
        ...recipeShareSummary,
        orderBy: {
          createdAt: "asc",
        },
      }),
    ]);

    return {
      sharedByMe,
      sharedWithMe,
    };
  });
