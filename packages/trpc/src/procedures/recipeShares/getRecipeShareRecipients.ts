import {
  prisma,
  RecipeShareType,
  userPublic,
  userPublicSchema,
  type Prisma,
} from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { getFriendshipIds } from "@recipesage/util/server/db";

export const getRecipeShareRecipients = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/recipeShares/getRecipeShareRecipients",
      tags: ["recipeShares"],
      summary:
        "Get the users who can view or edit one of the caller's recipes or labels, and which shares give them access",
      protect: true,
    },
  })
  .input(
    z.object({
      recipeId: z.uuid().optional(),
      labelId: z
        .uuid()
        .optional()
        .describe("Pass either a recipe ID or a label ID"),
    }),
  )
  .output(
    z.array(
      z.object({
        user: userPublicSchema,
        canEdit: z.boolean(),
        hasNotAcceptedFriendRequest: z
          .boolean()
          .describe("The user did not accept the caller's friend request yet"),
        shares: z.array(
          z.object({
            id: z.uuid(),
            type: z.enum(RecipeShareType),
            canEdit: z.boolean(),
            label: z
              .object({
                id: z.uuid(),
                title: z.string(),
              })
              .nullable(),
          }),
        ),
      }),
    ),
  )
  .query(async ({ ctx, input }) => {
    const ownerUserId = ctx.session.userId;
    const targetFilters: Prisma.RecipeShareWhereInput[] = [];

    if (input.recipeId && !input.labelId) {
      const recipe = await prisma.recipe.findUnique({
        where: {
          id: input.recipeId,
          userId: ownerUserId,
        },
        select: {
          id: true,
          recipeLabels: {
            select: {
              labelId: true,
            },
          },
        },
      });
      if (!recipe) return [];

      targetFilters.push(
        {
          recipeId: recipe.id,
        },
        {
          labelId: {
            in: recipe.recipeLabels.map((recipeLabel) => recipeLabel.labelId),
          },
        },
      );
    } else if (input.labelId && !input.recipeId) {
      const label = await prisma.label.findUnique({
        where: {
          id: input.labelId,
          userId: ownerUserId,
        },
        select: {
          id: true,
        },
      });
      if (!label) return [];

      targetFilters.push({
        labelId: label.id,
      });
    } else {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Pass either a recipeId or a labelId",
      });
    }

    const [recipeShares, { friends }] = await Promise.all([
      prisma.recipeShare.findMany({
        where: {
          ownerUserId,
          OR: [
            {
              type: RecipeShareType.ALL_RECIPES,
            },
            ...targetFilters,
          ],
        },
        select: {
          id: true,
          type: true,
          canEdit: true,
          label: {
            select: {
              id: true,
              title: true,
            },
          },
          recipientUser: userPublic,
        },
        orderBy: [{ type: "asc" }, { createdAt: "asc" }],
      }),
      getFriendshipIds(ownerUserId),
    ]);

    const friendIds = new Set(friends);
    const sharesByUserId = Map.groupBy(
      recipeShares,
      ({ recipientUser }) => recipientUser.id,
    );

    return [...sharesByUserId]
      .map(([userId, shares]) => ({
        user: shares[0].recipientUser,
        canEdit: shares.some((share) => share.canEdit),
        hasNotAcceptedFriendRequest: !friendIds.has(userId),
        shares: shares.map(({ id, type, canEdit, label }) => ({
          id,
          type,
          canEdit,
          label,
        })),
      }))
      .sort((a, b) => a.user.name.localeCompare(b.user.name));
  });
