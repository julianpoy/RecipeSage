import {
  prisma,
  RecipeShareType,
  userPublic,
  userPublicSchema,
} from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { getFriendshipIds } from "@recipesage/util/server/db";

export const getSharedLabels = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/recipeShares/getSharedLabels",
      tags: ["recipeShares"],
      summary: "Get the labels the caller shares, and with whom",
      protect: true,
    },
  })
  .output(
    z.array(
      z.object({
        labelId: z.uuid(),
        user: userPublicSchema,
        hasAllRecipes: z
          .boolean()
          .describe("The caller also shares all recipes with this user"),
        hasNotAcceptedFriendRequest: z
          .boolean()
          .describe("The user did not accept the caller's friend request yet"),
      }),
    ),
  )
  .query(async ({ ctx }) => {
    const [recipeShares, { friends }] = await Promise.all([
      prisma.recipeShare.findMany({
        where: {
          ownerUserId: ctx.session.userId,
          type: {
            in: [RecipeShareType.ALL_RECIPES, RecipeShareType.LABEL],
          },
        },
        select: {
          labelId: true,
          recipientUser: userPublic,
        },
        orderBy: {
          createdAt: "asc",
        },
      }),
      getFriendshipIds(ctx.session.userId),
    ]);

    const friendIds = new Set(friends);

    const allRecipesUserIds = new Set(
      recipeShares
        .filter((recipeShare) => !recipeShare.labelId)
        .map((recipeShare) => recipeShare.recipientUser.id),
    );

    return recipeShares.flatMap(({ labelId, recipientUser }) =>
      labelId
        ? {
            labelId,
            user: recipientUser,
            hasAllRecipes: allRecipesUserIds.has(recipientUser.id),
            hasNotAcceptedFriendRequest: !friendIds.has(recipientUser.id),
          }
        : [],
    );
  });
