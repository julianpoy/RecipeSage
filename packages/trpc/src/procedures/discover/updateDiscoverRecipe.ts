import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import * as Sentry from "@sentry/node";
import { prisma, DiscoverApprovalState } from "@recipesage/prisma";
import { TRPCError } from "@trpc/server";
import {
  enqueueImageDeletion,
  enqueueJob,
} from "@recipesage/util/server/general";
import {
  assertImagesOwned,
  assertDiscoverRecipesExist,
} from "@recipesage/util/server/trpc";
import { discoverRecipeContentInputSchema } from "./discoverRecipeSchemas";

export const updateDiscoverRecipe = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/discover/updateDiscoverRecipe",
      tags: ["discover"],
      summary: "Edit one of your published discover recipes",
      protect: true,
    },
  })
  .input(
    z.object({
      id: z.uuid(),
      content: discoverRecipeContentInputSchema,
      language: z.string().min(1).max(35),
      imageIds: z.array(z.uuid()).max(10),
      linkedDiscoverRecipeIds: z.array(z.uuid()).max(25),
    }),
  )
  .output(
    z.object({
      id: z.uuid(),
    }),
  )
  .mutation(async ({ ctx, input }) => {
    const existing = await prisma.discoverRecipe.findFirst({
      where: {
        id: input.id,
        authorId: ctx.session.userId,
        deletedAt: null,
      },
      select: {
        id: true,
        approvalState: true,
        discoverRecipeImages: {
          select: {
            imageId: true,
          },
        },
      },
    });

    if (!existing) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Could not find that discover recipe",
      });
    }

    await assertImagesOwned(input.imageIds, ctx.session.userId);

    const linkedIds = [...new Set(input.linkedDiscoverRecipeIds)].filter(
      (id) => id !== existing.id,
    );
    await assertDiscoverRecipesExist(linkedIds);

    const isModeratorShadowbanned =
      existing.approvalState === DiscoverApprovalState.MODERATOR_SHADOWBANNED;

    await prisma.$transaction(async (tx) => {
      await tx.discoverRecipe.update({
        where: {
          id: existing.id,
        },
        data: {
          ...input.content,
          language: input.language.trim().toLowerCase(),
          approvalState: isModeratorShadowbanned
            ? DiscoverApprovalState.MODERATOR_SHADOWBANNED
            : DiscoverApprovalState.PENDING,
          modifiedAt: new Date(),
        },
      });

      await tx.discoverRecipeImage.deleteMany({
        where: {
          discoverRecipeId: existing.id,
        },
      });

      if (input.imageIds.length) {
        await tx.discoverRecipeImage.createMany({
          data: input.imageIds.map((imageId, index) => ({
            discoverRecipeId: existing.id,
            imageId,
            order: index,
          })),
        });
      }

      const existingLinks = await tx.discoverRecipeLink.findMany({
        where: {
          discoverRecipeId: existing.id,
        },
        select: {
          linkedDiscoverRecipeId: true,
        },
      });
      const existingLinkedIds = new Set(
        existingLinks.map((link) => link.linkedDiscoverRecipeId),
      );

      const linkedIdsToRemove = [...existingLinkedIds].filter(
        (id) => !linkedIds.includes(id),
      );
      const linkedIdsToAdd = linkedIds.filter(
        (id) => !existingLinkedIds.has(id),
      );

      if (linkedIdsToRemove.length) {
        await tx.discoverRecipeLink.deleteMany({
          where: {
            discoverRecipeId: existing.id,
            linkedDiscoverRecipeId: {
              in: linkedIdsToRemove,
            },
          },
        });
      }

      if (linkedIdsToAdd.length) {
        await tx.discoverRecipeLink.createMany({
          data: linkedIdsToAdd.map((linkedDiscoverRecipeId) => ({
            discoverRecipeId: existing.id,
            linkedDiscoverRecipeId,
          })),
          skipDuplicates: true,
        });
      }
    });

    const removedImageIds = existing.discoverRecipeImages
      .map((discoverRecipeImage) => discoverRecipeImage.imageId)
      .filter((imageId) => !input.imageIds.includes(imageId));
    await enqueueImageDeletion(removedImageIds, ctx.session.userId).catch(
      (e) => {
        Sentry.captureException(e);
      },
    );

    if (!isModeratorShadowbanned) {
      await enqueueJob(
        {
          discoverModeration: {
            discoverRecipeId: existing.id,
          },
        },
        {
          attempts: 3,
          backoff: {
            type: "exponential",
            delay: 5000,
          },
        },
      );
    }

    return {
      id: existing.id,
    };
  });
