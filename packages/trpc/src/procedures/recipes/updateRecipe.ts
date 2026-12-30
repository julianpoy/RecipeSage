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
  getRecipeAccessLevelsById,
  getFriendshipUserIds,
  markRecipesForResync,
  getRecipeWithImageIds,
  lockRecipe,
  saveRecipeVersionIfChanged,
} from "@recipesage/util/server/db";
import {
  enqueueImageDeletion,
  hasRecipeContentChanged,
  shouldSaveRecipeVersion,
  type RecipeVersionContent,
} from "@recipesage/util/server/general";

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
      expectedSyncUpdatedAt: z.iso
        .datetime()
        .optional()
        .describe(
          "The syncUpdatedAt of the recipe when you loaded it. The update is rejected with a conflict if the recipe was changed since then.",
        ),
    }),
  )
  .output(
    z.object({
      id: z.uuid(),
    }),
  )
  .mutation(async ({ ctx, input }) => {
    const hasPropertyToUpdate = Object.entries(input).some(
      ([key, value]) =>
        key !== "id" && key !== "expectedSyncUpdatedAt" && value !== undefined,
    );
    if (!hasPropertyToUpdate) {
      throw new TRPCError({
        message: "You must specify at least one property to update",
        code: "BAD_REQUEST",
      });
    }

    const [accessLevelsById, initialRecipe] = await Promise.all([
      getRecipeAccessLevelsById(ctx.session.userId, [input.id]),
      prisma.recipe.findUnique({
        where: {
          id: input.id,
        },
        include: {
          recipeImages: true,
        },
      }),
    ]);
    const accessLevel = accessLevelsById.get(input.id);
    if (!initialRecipe || !accessLevel) {
      throw new TRPCError({
        message: "Recipe not found",
        code: "NOT_FOUND",
      });
    }
    if (accessLevel === "PUBLIC") {
      throw new TRPCError({
        message: "This recipe is not shared with you",
        code: "FORBIDDEN",
      });
    }

    const contentChanges = {
      title: input.title,
      description: input.description,
      yield: input.yield,
      activeTime: input.activeTime,
      totalTime: input.totalTime,
      source: input.source,
      url: input.url,
      notes: input.notes,
      ingredients: input.ingredients,
      instructions: input.instructions,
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
    } satisfies Partial<RecipeVersionContent>;

    const hasContentInput =
      input.imageIds !== undefined ||
      input.linkedRecipeIds !== undefined ||
      Object.values(contentChanges).some((value) => value !== undefined);
    if (accessLevel === "VIEWER" && hasContentInput) {
      throw new TRPCError({
        message: "You can only view this recipe",
        code: "FORBIDDEN",
      });
    }
    if (accessLevel !== "OWNER" && input.folder !== undefined) {
      throw new TRPCError({
        message: "Only the owner of a recipe can move it",
        code: "FORBIDDEN",
      });
    }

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

    const lastMadeAt = input.lastMadeAt
      ? new Date(input.lastMadeAt)
      : input.lastMadeAt;

    const shouldSaveVersion = await shouldSaveRecipeVersion({
      editorUserId: ctx.session.userId,
      ownerUserId: initialRecipe.userId,
    });

    const { id, possiblyUnusedImageIds } = await prisma.$transaction(
      async (tx) => {
        await lockRecipe(input.id, tx);
        const previousRecipe = await getRecipeWithImageIds(input.id, tx);
        if (
          input.expectedSyncUpdatedAt &&
          new Date(input.expectedSyncUpdatedAt).getTime() !==
            previousRecipe.syncUpdatedAt.getTime()
        ) {
          throw new TRPCError({
            message: "This recipe was changed since you loaded it",
            code: "CONFLICT",
          });
        }

        const removedImageIds = recipeImages
          ? previousRecipe.imageIds.filter(
              (imageId) =>
                !recipeImages.some(
                  (recipeImage) => recipeImage.imageId === imageId,
                ),
            )
          : [];

        const existingLinks = await tx.recipeLink.findMany({
          where: {
            recipeId: input.id,
          },
          select: {
            linkedRecipeId: true,
          },
        });
        const existingLinkedRecipeIds = new Set(
          existingLinks.map((link) => link.linkedRecipeId),
        );
        const updatedLinkedRecipeIds =
          input.linkedRecipeIds ?? Array.from(existingLinkedRecipeIds);
        const linkedRecipeIdsToRemove = Array.from(
          existingLinkedRecipeIds,
        ).filter((id) => !updatedLinkedRecipeIds.includes(id));
        const linkedRecipeIdsToAdd = updatedLinkedRecipeIds.filter(
          (id) => !existingLinkedRecipeIds.has(id),
        );

        if (linkedRecipeIdsToAdd.length > 0) {
          const { friends } = await getFriendshipUserIds(
            ctx.session.userId,
            tx,
          );
          const allowedUserIds = [ctx.session.userId, ...friends];

          const linkedRecipes = await tx.recipe.findMany({
            where: {
              id: {
                in: linkedRecipeIdsToAdd,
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

          const missingRecipeIds = linkedRecipeIdsToAdd.filter(
            (id) => !linkedRecipes.find((r) => r.id === id),
          );
          if (missingRecipeIds.length > 0) {
            throw new TRPCError({
              message: "One or more linked recipes do not exist",
              code: "NOT_FOUND",
            });
          }
        }

        const isContentChanged =
          linkedRecipeIdsToRemove.length > 0 ||
          linkedRecipeIdsToAdd.length > 0 ||
          hasRecipeContentChanged(
            previousRecipe,
            contentChanges,
            recipeImages?.map((recipeImage) => recipeImage.imageId),
          );
        const isMoved =
          input.folder !== undefined && input.folder !== previousRecipe.folder;

        let recipeIdsLosingLink: string[] = [];
        if (input.linkedRecipeIds !== undefined) {
          const linkedAccessLevelsById = await getRecipeAccessLevelsById(
            ctx.session.userId,
            [...linkedRecipeIdsToRemove, ...linkedRecipeIdsToAdd],
            tx,
          );
          const canEditLinkedRecipe = (id: string) => {
            const accessLevel = linkedAccessLevelsById.get(id);
            return accessLevel === "OWNER" || accessLevel === "EDITOR";
          };
          recipeIdsLosingLink =
            linkedRecipeIdsToRemove.filter(canEditLinkedRecipe);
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
                    in: recipeIdsLosingLink,
                  },
                  linkedRecipeId: input.id,
                },
              ],
            },
          });

          const recipeLinks = linkedRecipeIdsToAdd.flatMap((linkedId) => [
            {
              recipeId: input.id,
              linkedRecipeId: linkedId,
            },
            ...(canEditLinkedRecipe(linkedId)
              ? [
                  {
                    recipeId: linkedId,
                    linkedRecipeId: input.id,
                  },
                ]
              : []),
          ]);

          if (recipeLinks.length > 0) {
            await tx.recipeLink.createMany({
              data: recipeLinks,
              skipDuplicates: true,
            });
          }
        }

        if (recipeLabels) {
          await tx.recipeLabel.deleteMany({
            where: {
              recipeId: input.id,
              label: {
                userId: ctx.session.userId,
              },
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

        const now = new Date();
        const recipe = await tx.recipe.update({
          where: {
            id: input.id,
          },
          data: {
            ...contentChanges,
            updatedAt: isContentChanged || isMoved ? now : undefined,
            syncUpdatedAt: now,
            folder: input.folder,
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

        if (input.rating !== undefined || lastMadeAt !== undefined) {
          await tx.recipePersonalDetails.upsert({
            where: {
              userId_recipeId: {
                userId: ctx.session.userId,
                recipeId: input.id,
              },
            },
            create: {
              userId: ctx.session.userId,
              recipeId: input.id,
              rating: input.rating,
              lastMadeAt,
            },
            update: {
              rating: input.rating,
              lastMadeAt,
            },
          });
        }

        await markRecipesForResync(
          {
            OR: [
              {
                recipeLinks: {
                  some: {
                    linkedRecipeId: input.id,
                  },
                },
              },
              {
                id: {
                  in: recipeIdsLosingLink,
                },
              },
            ],
          },
          tx,
        );

        const { possiblyUnusedImageIds } = shouldSaveVersion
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

    await enqueueImageDeletion(possiblyUnusedImageIds).catch((e) => {
      Sentry.captureException(e);
    });

    return {
      id,
    };
  });
