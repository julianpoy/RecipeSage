import { LabelSummary, labelSummarySchema, prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { cleanLabelTitle } from "@recipesage/util/shared";
import {
  getLabelSummarySelectWithVisibleRecipeCount,
  getRecipeAccessLevelsById,
  markRecipesForResync,
} from "@recipesage/util/server/db";

export const upsertLabel = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/labels/upsertLabel",
      tags: ["labels"],
      summary: "Create or update a label",
      protect: true,
    },
  })
  .output(labelSummarySchema)
  .input(
    z.object({
      title: z.string().min(1).max(100),
      labelGroupId: z
        .uuid()
        .nullable()
        .optional()
        .describe(
          "The label group to assign this label to. Null for no group, undefined to leave unchanged if-exists",
        ),
      addToRecipeIds: z.array(z.uuid()).min(1).nullable(),
    }),
  )
  .mutation(async ({ ctx, input }): Promise<LabelSummary> => {
    const title = cleanLabelTitle(input.title);
    if (!title.length) {
      throw new TRPCError({
        message: "Label title invalid",
        code: "BAD_REQUEST",
      });
    }

    const existingLabel = await prisma.label.findFirst({
      where: {
        userId: ctx.session.userId,
        title,
      },
    });

    if (input.labelGroupId) {
      const labelGroup = await prisma.labelGroup.findFirst({
        where: {
          userId: ctx.session.userId,
          id: input.labelGroupId,
        },
      });

      if (!labelGroup) {
        throw new TRPCError({
          message: "Label group not found",
          code: "NOT_FOUND",
        });
      }
    }

    return await prisma.$transaction(
      async (tx) => {
        const recipeIds = [...new Set(input.addToRecipeIds)];
        const accessLevelsById = await getRecipeAccessLevelsById(
          ctx.session.userId,
          recipeIds,
          tx,
        );
        if (accessLevelsById.size !== recipeIds.length) {
          throw new TRPCError({
            message: "One or more recipes could not be found",
            code: "NOT_FOUND",
          });
        }
        if ([...accessLevelsById.values()].includes("PUBLIC")) {
          throw new TRPCError({
            message:
              "You can only label your own recipes and recipes that are shared with you",
            code: "FORBIDDEN",
          });
        }

        let id = "";
        if (existingLabel) {
          await tx.label.update({
            where: {
              id: existingLabel.id,
            },
            data: {
              title,
              labelGroupId: input.labelGroupId,
            },
          });
          id = existingLabel.id;

          if (
            input.labelGroupId !== undefined &&
            input.labelGroupId !== existingLabel.labelGroupId
          ) {
            await markRecipesForResync(
              {
                recipeLabels: {
                  some: {
                    labelId: id,
                  },
                },
              },
              tx,
            );
          }
        } else {
          const _label = await tx.label.create({
            data: {
              title,
              userId: ctx.session.userId,
              labelGroupId: input.labelGroupId,
            },
          });
          id = _label.id;
        }

        if (recipeIds.length) {
          await tx.recipeLabel.createMany({
            data: recipeIds.map((recipeId) => ({
              recipeId,
              labelId: id,
            })),
            skipDuplicates: true,
          });
          await markRecipesForResync(
            {
              id: {
                in: recipeIds,
              },
            },
            tx,
          );
        }

        return tx.label.findUniqueOrThrow({
          where: {
            id,
          },
          ...(await getLabelSummarySelectWithVisibleRecipeCount(
            ctx.session.userId,
            tx,
          )),
        });
      },
      {
        timeout: 30000,
      },
    );
  });
