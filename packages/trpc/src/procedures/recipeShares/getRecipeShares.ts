import {
  prisma,
  recipeShareSummary,
  recipeShareSummarySchema,
  RecipeShareType,
  type Prisma,
} from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { getFriendshipUserIds } from "@recipesage/util/server/db";

export const getRecipeShares = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/recipeShares/getRecipeShares",
      tags: ["recipeShares"],
      summary: "Get the shares you created and the shares you received",
      protect: true,
    },
  })
  .input(
    z.object({
      userId: z
        .uuid()
        .optional()
        .describe("Only get the shares between you and this user"),
      recipeId: z
        .uuid()
        .optional()
        .describe("Only get the shares that include this recipe"),
      labelId: z
        .uuid()
        .optional()
        .describe("Only get the shares that include all recipes of this label"),
      type: z
        .enum(RecipeShareType)
        .optional()
        .describe("Only get the shares of this type"),
      direction: z
        .enum(["sharedByMe", "sharedWithMe"])
        .optional()
        .describe(
          "Only get the shares you created or only the shares you received. The other list is then empty.",
        ),
    }),
  )
  .output(
    z.object({
      sharedByMe: z.array(recipeShareSummarySchema),
      sharedWithMe: z.array(recipeShareSummarySchema),
    }),
  )
  .query(async ({ ctx, input }) => {
    const { friends } = await getFriendshipUserIds(ctx.session.userId);

    const whereByDirection = {
      sharedByMe: {
        ownerUserId: ctx.session.userId,
        recipientUserId: input.userId,
      },
      sharedWithMe: {
        ownerUserId: {
          in: friends.filter(
            (friendId) => !input.userId || friendId === input.userId,
          ),
        },
        recipientUserId: ctx.session.userId,
      },
    } satisfies Record<string, Prisma.RecipeShareWhereInput>;
    const filters: Prisma.RecipeShareWhereInput[] = [
      input.direction
        ? whereByDirection[input.direction]
        : { OR: Object.values(whereByDirection) },
      { type: input.type },
    ];
    if (input.recipeId) {
      const includesRecipeByType: Record<
        RecipeShareType,
        Prisma.RecipeShareWhereInput
      > = {
        [RecipeShareType.ALL_RECIPES]: {
          type: RecipeShareType.ALL_RECIPES,
        },
        [RecipeShareType.LABEL]: {
          label: {
            recipeLabels: {
              some: {
                recipeId: input.recipeId,
              },
            },
          },
        },
        [RecipeShareType.RECIPE]: {
          recipeId: input.recipeId,
        },
      };
      filters.push({
        ownerUser: {
          recipes: {
            some: {
              id: input.recipeId,
            },
          },
        },
        OR: Object.values(includesRecipeByType),
      });
    }
    if (input.labelId) {
      const includesLabelByType: Record<
        RecipeShareType,
        Prisma.RecipeShareWhereInput | null
      > = {
        [RecipeShareType.ALL_RECIPES]: {
          type: RecipeShareType.ALL_RECIPES,
        },
        [RecipeShareType.LABEL]: {
          labelId: input.labelId,
        },
        [RecipeShareType.RECIPE]: null,
      };
      filters.push({
        ownerUser: {
          labels: {
            some: {
              id: input.labelId,
            },
          },
        },
        OR: Object.values(includesLabelByType).filter(
          (where) => where !== null,
        ),
      });
    }

    const recipeShares = await prisma.recipeShare.findMany({
      where: {
        AND: filters,
      },
      ...recipeShareSummary,
      orderBy: [{ type: "asc" }, { createdAt: "asc" }],
    });

    const friendUserIds = new Set(friends);
    const isSharedByMe = (recipeShare: { ownerUser: { id: string } }) =>
      recipeShare.ownerUser.id === ctx.session.userId;
    return {
      sharedByMe: recipeShares.filter(isSharedByMe).map((recipeShare) => ({
        ...recipeShare,
        isFriendRequestAccepted: friendUserIds.has(
          recipeShare.recipientUser.id,
        ),
      })),
      sharedWithMe: recipeShares
        .filter((recipeShare) => !isSharedByMe(recipeShare))
        .map((recipeShare) => ({
          ...recipeShare,
          isFriendRequestAccepted: true,
        })),
    };
  });
