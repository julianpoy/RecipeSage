import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  deleteRecipeSharesAndMarkForResync,
  markRecipesForResync,
} from "@recipesage/util/server/db";
import { broadcastRecipeSharesUpdated } from "@recipesage/util/server/general";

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

    const endedShares = await prisma.$transaction(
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

        await tx.recipeLabel.createMany({
          data: recipeIdsToUpdate.map((recipeId) => ({
            recipeId,
            labelId: input.targetId,
          })),
          skipDuplicates: true,
        });

        const endedShares = await deleteRecipeSharesAndMarkForResync(
          {
            labelId: input.sourceId,
          },
          tx,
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

        await tx.label.deleteMany({
          where: {
            id: input.sourceId,
          },
        });

        return endedShares;
      },
      {
        timeout: 30000,
      },
    );

    broadcastRecipeSharesUpdated(endedShares);

    return "ok";
  });
