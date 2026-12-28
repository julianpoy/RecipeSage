import {
  prisma,
  RecipeShareAccessLevel,
  RecipeShareType,
  type RecipeShare,
} from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { getFriendshipUserIds } from "@recipesage/util/server/db";
import { broadcastRecipeSharesUpdated } from "@recipesage/util/server/general";
import { UPSERT_RECIPE_SHARES_PAGINATION_LIMIT } from "@recipesage/util/shared";

const shareTargetSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal(RecipeShareType.ALL_RECIPES),
  }),
  z.object({
    type: z.literal(RecipeShareType.LABEL),
    labelId: z.uuid(),
  }),
  z.object({
    type: z.literal(RecipeShareType.RECIPE),
    recipeId: z.uuid(),
  }),
]);

const getTargetColumns = (
  target: z.infer<typeof shareTargetSchema>,
): Pick<RecipeShare, "type" | "recipeId" | "labelId"> => {
  switch (target.type) {
    case RecipeShareType.ALL_RECIPES:
      return { type: target.type, recipeId: null, labelId: null };
    case RecipeShareType.LABEL:
      return { type: target.type, recipeId: null, labelId: target.labelId };
    case RecipeShareType.RECIPE:
      return { type: target.type, recipeId: target.recipeId, labelId: null };
  }
};

export const upsertRecipeShares = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipeShares/upsertRecipeShares",
      tags: ["recipeShares"],
      summary:
        "Share your recipes with friends, or change what friends can do with recipes that you share",
      protect: true,
    },
  })
  .input(
    z.object({
      shares: z
        .array(
          z.object({
            recipientUserId: z
              .uuid()
              .describe(
                "A friend, or a user who did not accept your friend request yet. That user gets access when they accept it.",
              ),
            target: shareTargetSchema,
            accessLevel: z.enum(RecipeShareAccessLevel),
          }),
        )
        .min(1)
        .max(UPSERT_RECIPE_SHARES_PAGINATION_LIMIT),
    }),
  )
  .output(z.string())
  .mutation(async ({ ctx, input }): Promise<string> => {
    const ownerUserId = ctx.session.userId;
    const shares = input.shares.map(
      ({ recipientUserId, target, accessLevel }) => ({
        ...getTargetColumns(target),
        ownerUserId,
        recipientUserId,
        accessLevel,
      }),
    );

    await prisma.$transaction(
      async (tx) => {
        const { friends, outgoingRequests } = await getFriendshipUserIds(
          ownerUserId,
          tx,
        );
        const allowedUserIds = new Set([...friends, ...outgoingRequests]);
        if (
          shares.some(
            ({ recipientUserId }) => !allowedUserIds.has(recipientUserId),
          )
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "You can only share recipes with your friends",
          });
        }

        const labelIds = new Set(
          shares.flatMap(({ labelId }) => labelId ?? []),
        );
        const ownedLabelCount = await tx.label.count({
          where: {
            id: {
              in: [...labelIds],
            },
            userId: ownerUserId,
          },
        });
        if (ownedLabelCount !== labelIds.size) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Label not found",
          });
        }

        const recipeIds = new Set(
          shares.flatMap(({ recipeId }) => recipeId ?? []),
        );
        const recipes = await tx.recipe.findMany({
          where: {
            id: {
              in: [...recipeIds],
            },
          },
          select: {
            userId: true,
          },
        });
        if (recipes.length !== recipeIds.size) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Recipe not found",
          });
        }
        if (recipes.some((recipe) => recipe.userId !== ownerUserId)) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You can only share your own recipes",
          });
        }

        await tx.recipeShare.createMany({
          data: shares,
          skipDuplicates: true,
        });
        for (const [accessLevel, sharesWithAccessLevel] of Map.groupBy(
          shares,
          (share) => share.accessLevel,
        )) {
          await tx.recipeShare.updateMany({
            where: {
              ownerUserId,
              accessLevel: {
                not: accessLevel,
              },
              OR: sharesWithAccessLevel.map(
                ({ recipientUserId, type, recipeId, labelId }) => ({
                  recipientUserId,
                  type,
                  recipeId,
                  labelId,
                }),
              ),
            },
            data: {
              accessLevel,
            },
          });
        }
      },
      {
        timeout: 30000,
      },
    );

    broadcastRecipeSharesUpdated(shares);

    return "Saved";
  });
