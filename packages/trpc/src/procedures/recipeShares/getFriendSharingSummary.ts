import { prisma, RecipeShareType } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { getFriendOfUserWhere } from "@recipesage/util/server/db";

export const getFriendSharingSummary = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/recipeShares/getFriendSharingSummary",
      tags: ["recipeShares"],
      summary:
        "Get the users the caller shares recipes with, and the users who share recipes with the caller",
      protect: true,
    },
  })
  .output(
    z.object({
      sharedByMeUserIds: z.array(z.uuid()),
      sharedWithMeUserIds: z.array(z.uuid()),
      allRecipesSharedByMe: z.array(
        z.object({
          userId: z.uuid(),
          canEdit: z.boolean(),
        }),
      ),
    }),
  )
  .query(async ({ ctx }) => {
    const [sharedByMe, sharedWithMe, allRecipesShares] = await Promise.all([
      prisma.recipeShare.groupBy({
        by: ["recipientUserId"],
        where: {
          ownerUserId: ctx.session.userId,
        },
      }),
      prisma.recipeShare.groupBy({
        by: ["ownerUserId"],
        where: {
          recipientUserId: ctx.session.userId,
          ownerUser: getFriendOfUserWhere(ctx.session.userId),
        },
      }),
      prisma.recipeShare.findMany({
        where: {
          ownerUserId: ctx.session.userId,
          type: RecipeShareType.ALL_RECIPES,
        },
        select: {
          recipientUserId: true,
          canEdit: true,
        },
      }),
    ]);

    return {
      sharedByMeUserIds: sharedByMe.map((share) => share.recipientUserId),
      sharedWithMeUserIds: sharedWithMe.map((share) => share.ownerUserId),
      allRecipesSharedByMe: allRecipesShares.map((share) => ({
        userId: share.recipientUserId,
        canEdit: share.canEdit,
      })),
    };
  });
