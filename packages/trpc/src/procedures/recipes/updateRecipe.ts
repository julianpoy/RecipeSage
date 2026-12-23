import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import * as Sentry from "@sentry/node";
import { TRPCError } from "@trpc/server";
import {
  MULTIPLE_IMAGES_UNLOCKED_LIMIT,
  userHasCapability,
} from "@recipesage/util/server/capabilities";
import { Capabilities } from "@recipesage/util/shared";
import {
  getFriendshipIds,
  markRecipesForResync,
  enqueueImageDeletionByOwner,
  getRecipeWithImageIds,
  lockRecipe,
  saveRecipeVersionIfChanged,
  shouldSaveRecipeVersion,
} from "@recipesage/util/server/db";

export const updateRecipe = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipes/updateRecipe",
      tags: ["recipes"],
      summary: "Update a recipe",
      protect: true,
    },
  })
  .input(
    z.object({
      id: z.uuid(),
      title: z.string().trim().min(1).max(254).optional(),
      description: z.string().optional(),
      yield: z.string().optional(),
      activeTime: z.string().optional(),
      totalTime: z.string().optional(),
      source: z.string().optional(),
      url: z.string().optional(),
      notes: z.string().optional(),
      ingredients: z.string().optional(),
      instructions: z.string().optional(),
      rating: z.number().min(1).max(5).nullable().optional(),
      folder: z.union([z.literal("main"), z.literal("inbox")]).optional(),
      labelIds: z.array(z.uuid()).optional(),
      imageIds: z.array(z.uuid()).optional(),
      lastMadeAt: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable()
        .optional(),
      linkedRecipeIds: z.array(z.uuid()).max(100).optional(),
      nutritionServingSize: z.string().nullable().optional(),
      nutritionCalories: z.number().min(0).nullable().optional(),
      nutritionTotalFat: z.number().min(0).nullable().optional(),
      nutritionSaturatedFat: z.number().min(0).nullable().optional(),
      nutritionTransFat: z.number().min(0).nullable().optional(),
      nutritionPolyunsaturatedFat: z.number().min(0).nullable().optional(),
      nutritionMonounsaturatedFat: z.number().min(0).nullable().optional(),
      nutritionCholesterol: z.number().min(0).nullable().optional(),
      nutritionSodium: z.number().min(0).nullable().optional(),
      nutritionTotalCarbs: z.number().min(0).nullable().optional(),
      nutritionDietaryFiber: z.number().min(0).nullable().optional(),
      nutritionTotalSugars: z.number().min(0).nullable().optional(),
      nutritionAddedSugars: z.number().min(0).nullable().optional(),
      nutritionProtein: z.number().min(0).nullable().optional(),
      nutritionVitaminD: z.number().min(0).nullable().optional(),
      nutritionCalcium: z.number().min(0).nullable().optional(),
      nutritionIron: z.number().min(0).nullable().optional(),
      nutritionPotassium: z.number().min(0).nullable().optional(),
      nutritionOtherDetails: z.string().nullable().optional(),
    }),
  )
  .output(
    z.object({
      id: z.uuid(),
    }),
  )
  .mutation(async ({ ctx, input }) => {
    const hasPropertyToUpdate = Object.entries(input).some(
      ([key, value]) => key !== "id" && value !== undefined,
    );
    if (!hasPropertyToUpdate) {
      throw new TRPCError({
        message: "You must specify at least one property to update",
        code: "BAD_REQUEST",
      });
    }

    const initialRecipe = await prisma.recipe.findUnique({
      where: {
        id: input.id,
        userId: ctx.session.userId,
      },
      include: {
        recipeImages: true,
      },
    });
    if (!initialRecipe) {
      throw new TRPCError({
        message: "Recipe not found",
        code: "NOT_FOUND",
      });
    }

    const _existingLinkedRecipeIds = await prisma.recipeLink.findMany({
      where: {
        recipeId: input.id,
      },
      select: {
        linkedRecipeId: true,
      },
    });
    const existingLinkedRecipeIds = new Set(
      _existingLinkedRecipeIds.map((link) => link.linkedRecipeId),
    );

    if (input.labelIds) {
      const doesNotOwnAssignedLabel = !!(await prisma.label.findFirst({
        where: {
          id: {
            in: input.labelIds,
          },
          userId: {
            not: ctx.session.userId,
          },
        },
      }));

      if (doesNotOwnAssignedLabel) {
        throw new TRPCError({
          message: "You do not own one of the specified label ids",
          code: "FORBIDDEN",
        });
      }
    }

    if (input.linkedRecipeIds) {
      const newLinkedRecipeIds = input.linkedRecipeIds.filter(
        (id) => !existingLinkedRecipeIds.has(id),
      );

      if (newLinkedRecipeIds.length > 0) {
        const friendshipIds = await getFriendshipIds(ctx.session.userId);
        const allowedUserIds = [ctx.session.userId, ...friendshipIds.friends];

        const linkedRecipes = await prisma.recipe.findMany({
          where: {
            id: {
              in: newLinkedRecipeIds,
            },
          },
          select: {
            id: true,
            userId: true,
          },
        });

        const cannotLinkToRecipe = linkedRecipes.find(
          (recipe) => !allowedUserIds.includes(recipe.userId),
        );

        if (cannotLinkToRecipe) {
          throw new TRPCError({
            message:
              "You can only link to recipes you own or recipes from friends",
            code: "FORBIDDEN",
          });
        }

        const missingRecipeIds = newLinkedRecipeIds.filter(
          (id) => !linkedRecipes.find((r) => r.id === id),
        );
        if (missingRecipeIds.length > 0) {
          throw new TRPCError({
            message: "One or more linked recipes do not exist",
            code: "NOT_FOUND",
          });
        }
      }
    }

    const recipeLabels = input.labelIds?.map((labelId) => ({
      labelId,
    }));

    const recipeImages = input.imageIds?.map((imageId, idx) => ({
      imageId,
      order: idx,
    }));

    if (recipeImages) {
      const multipleImagesEnabled = await userHasCapability(
        ctx.session.userId,
        Capabilities.MultipleImages,
      );
      if (multipleImagesEnabled) {
        recipeImages.splice(MULTIPLE_IMAGES_UNLOCKED_LIMIT);
      } else {
        // We don't want to break user's experience for:
        // 1. Multiple images has expired, so they're updating a recipe they created when it was valid
        // 2. This recipe was shared to them via another user who has multiple images enabled, and they're making adjustments to the recipe
        // In this case we allow just as many images as were originally on the recipe, to a minimum of 1.
        const allowedCount = Math.max(1, initialRecipe.recipeImages.length);
        recipeImages.splice(allowedCount);
      }
    }

    const shouldSaveVersion = await shouldSaveRecipeVersion({
      editorUserId: ctx.session.userId,
      ownerUserId: initialRecipe.userId,
    });

    const { id, possiblyUnusedImageIds } = await prisma.$transaction(
      async (tx) => {
        await lockRecipe(input.id, tx);
        const previousRecipeImages = await tx.recipeImage.findMany({
          where: {
            recipeId: input.id,
          },
          select: {
            imageId: true,
          },
        });
        const removedImageIds = recipeImages
          ? previousRecipeImages
              .map((recipeImage) => recipeImage.imageId)
              .filter(
                (imageId) =>
                  !recipeImages.some(
                    (recipeImage) => recipeImage.imageId === imageId,
                  ),
              )
          : [];
        const previousRecipe = shouldSaveVersion
          ? await getRecipeWithImageIds(input.id, tx)
          : null;

        if (input.linkedRecipeIds !== undefined) {
          const currentLinkedIds = input.linkedRecipeIds;
          const linkedRecipeIdsToRemove = Array.from(
            existingLinkedRecipeIds,
          ).filter((id) => !currentLinkedIds.includes(id));
          const linkedRecipeIdsToAdd = currentLinkedIds.filter(
            (id) => !existingLinkedRecipeIds.has(id),
          );

          await tx.recipeLink.deleteMany({
            where: {
              OR: [
                {
                  recipeId: input.id,
                  linkedRecipeId: {
                    in: linkedRecipeIdsToRemove,
                  },
                },
                {
                  recipeId: {
                    in: linkedRecipeIdsToRemove,
                  },
                  linkedRecipeId: input.id,
                },
              ],
            },
          });

          const bidirectionalLinks = linkedRecipeIdsToAdd.flatMap(
            (linkedId) => [
              {
                recipeId: input.id,
                linkedRecipeId: linkedId,
              },
              {
                recipeId: linkedId,
                linkedRecipeId: input.id,
              },
            ],
          );

          if (bidirectionalLinks.length > 0) {
            await tx.recipeLink.createMany({
              data: bidirectionalLinks,
              skipDuplicates: true,
            });
          }
        }

        if (recipeLabels) {
          await tx.recipeLabel.deleteMany({
            where: {
              recipeId: input.id,
            },
          });
        }

        if (recipeImages) {
          await tx.recipeImage.deleteMany({
            where: {
              recipeId: input.id,
            },
          });
        }

        const recipe = await tx.recipe.update({
          where: {
            id: input.id,
          },
          data: {
            title: input.title,
            userId: ctx.session.userId,
            updatedAt: new Date(),
            description: input.description,
            yield: input.yield,
            activeTime: input.activeTime,
            totalTime: input.totalTime,
            source: input.source,
            url: input.url,
            notes: input.notes,
            ingredients: input.ingredients,
            instructions: input.instructions,
            rating: input.rating,
            nutritionServingSize: input.nutritionServingSize,
            nutritionCalories: input.nutritionCalories,
            nutritionTotalFat: input.nutritionTotalFat,
            nutritionSaturatedFat: input.nutritionSaturatedFat,
            nutritionTransFat: input.nutritionTransFat,
            nutritionPolyunsaturatedFat: input.nutritionPolyunsaturatedFat,
            nutritionMonounsaturatedFat: input.nutritionMonounsaturatedFat,
            nutritionCholesterol: input.nutritionCholesterol,
            nutritionSodium: input.nutritionSodium,
            nutritionTotalCarbs: input.nutritionTotalCarbs,
            nutritionDietaryFiber: input.nutritionDietaryFiber,
            nutritionTotalSugars: input.nutritionTotalSugars,
            nutritionAddedSugars: input.nutritionAddedSugars,
            nutritionProtein: input.nutritionProtein,
            nutritionVitaminD: input.nutritionVitaminD,
            nutritionCalcium: input.nutritionCalcium,
            nutritionIron: input.nutritionIron,
            nutritionPotassium: input.nutritionPotassium,
            nutritionOtherDetails: input.nutritionOtherDetails,
            folder: input.folder,
            lastMadeAt: input.lastMadeAt
              ? new Date(input.lastMadeAt)
              : input.lastMadeAt,
            recipeLabels: recipeLabels
              ? {
                  createMany: {
                    data: recipeLabels,
                  },
                }
              : undefined,
            recipeImages: recipeImages
              ? {
                  createMany: {
                    data: recipeImages,
                  },
                }
              : undefined,
          },
        });

        await markRecipesForResync(
          {
            id: {
              in: [
                ...existingLinkedRecipeIds,
                ...(input.linkedRecipeIds ?? []),
              ],
            },
          },
          tx,
        );

        const { possiblyUnusedImageIds } = previousRecipe
          ? await saveRecipeVersionIfChanged(
              { previousRecipe, changedByUserId: ctx.session.userId },
              tx,
            )
          : { possiblyUnusedImageIds: removedImageIds };

        return {
          id: recipe.id,
          possiblyUnusedImageIds,
        };
      },
      {
        timeout: 30000,
      },
    );

    await enqueueImageDeletionByOwner(possiblyUnusedImageIds).catch((e) => {
      Sentry.captureException(e);
    });

    return {
      id,
    };
  });
