import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  markRecipesForResync,
  removeLostRecipeAccess,
} from "@recipesage/util/server/db";

export const mergeLabels = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/labels/mergeLabels",
      tags: ["labels"],
      summary: "Merge a source label into a target label",
      protect: true,
    },
  })
  .input(
    z.object({
      sourceId: z.uuid(),
      targetId: z.uuid(),
    }),
  )
  .output(z.string())
  .mutation(async ({ ctx, input }) => {
    if (input.sourceId === input.targetId) {
      throw new TRPCError({
        message: "Source label id cannot match destination label id",
        code: "BAD_REQUEST",
      });
    }

    await prisma.$transaction(
      async (tx) => {
        const sourceLabel = await tx.label.findUnique({
          where: {
            id: input.sourceId,
            userId: ctx.session.userId,
          },
          select: {
            id: true,
            recipeLabels: {
              select: {
                recipeId: true,
              },
            },
          },
        });

        if (!sourceLabel) {
          throw new TRPCError({
            message: "Source label not found",
            code: "NOT_FOUND",
          });
        }

        const targetLabel = await tx.label.findUnique({
          where: {
            id: input.targetId,
            userId: ctx.session.userId,
          },
          select: {
            id: true,
            recipeLabels: {
              select: {
                recipeId: true,
              },
            },
          },
        });

        if (!targetLabel) {
          throw new TRPCError({
            message: "Target label not found",
            code: "NOT_FOUND",
          });
        }

        const sourceLabelRecipeIds = sourceLabel.recipeLabels.map(
          (recipeLabel) => recipeLabel.recipeId,
        );
        const targetLabelRecipeIds = targetLabel.recipeLabels.map(
          (recipeLabel) => recipeLabel.recipeId,
        );

        const recipeIdsToUpdate = sourceLabelRecipeIds.filter(
          (recipeId) => !targetLabelRecipeIds.includes(recipeId),
        );

        await markRecipesForResync(
          {
            recipeLabels: {
              some: {
                labelId: input.sourceId,
              },
            },
          },
          tx,
        );

        await tx.recipeLabel.updateMany({
          data: {
            labelId: input.targetId,
          },
          where: {
            labelId: input.sourceId,
            recipeId: {
              in: recipeIdsToUpdate,
            },
          },
        });

        const recipeShares = await tx.recipeShare.findMany({
          where: {
            labelId: input.sourceId,
          },
          select: {
            recipientUserId: true,
          },
        });

        await tx.label.deleteMany({
          where: {
            id: input.sourceId,
          },
        });

        await removeLostRecipeAccess(
          {
            ownerUserId: ctx.session.userId,
            recipientUserIds: recipeShares.map(
              (recipeShare) => recipeShare.recipientUserId,
            ),
          },
          tx,
        );
      },
      {
        timeout: 30000,
      },
    );

    return "ok";
  });
