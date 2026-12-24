import { prisma, recipeVersionSummary } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import * as Sentry from "@sentry/node";
import { TRPCError } from "@trpc/server";
import {
  enqueueImageDeletionByOwner,
  getRecipeWithImageIds,
  lockRecipesAndGetAccess,
  markRecipesForResync,
  getEditableRecipeWhere,
  saveRecipeVersionIfChanged,
  type RecipeVersionContent,
} from "@recipesage/util/server/db";

export const restoreRecipeVersion = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipes/restoreRecipeVersion",
      tags: ["recipes"],
      summary: "Restore a recipe to a saved past version",
      protect: true,
    },
  })
  .input(
    z.object({
      id: z.uuid(),
    }),
  )
  .output(
    z.object({
      id: z.uuid(),
    }),
  )
  .mutation(async ({ ctx, input }) => {
    const version = await prisma.recipeVersion.findUnique({
      where: {
        id: input.id,
        recipe: await getEditableRecipeWhere(ctx.session.userId),
      },
      ...recipeVersionSummary,
    });

    if (!version) {
      throw new TRPCError({
        message: "Recipe version not found",
        code: "NOT_FOUND",
      });
    }

    const { recipeId } = version;
    const content = {
      title: version.title,
      description: version.description,
      yield: version.yield,
      activeTime: version.activeTime,
      totalTime: version.totalTime,
      source: version.source,
      url: version.url,
      notes: version.notes,
      ingredients: version.ingredients,
      instructions: version.instructions,
      nutritionServingSize: version.nutritionServingSize,
      nutritionCalories: version.nutritionCalories,
      nutritionTotalFat: version.nutritionTotalFat,
      nutritionSaturatedFat: version.nutritionSaturatedFat,
      nutritionTransFat: version.nutritionTransFat,
      nutritionPolyunsaturatedFat: version.nutritionPolyunsaturatedFat,
      nutritionMonounsaturatedFat: version.nutritionMonounsaturatedFat,
      nutritionCholesterol: version.nutritionCholesterol,
      nutritionSodium: version.nutritionSodium,
      nutritionTotalCarbs: version.nutritionTotalCarbs,
      nutritionDietaryFiber: version.nutritionDietaryFiber,
      nutritionTotalSugars: version.nutritionTotalSugars,
      nutritionAddedSugars: version.nutritionAddedSugars,
      nutritionProtein: version.nutritionProtein,
      nutritionVitaminD: version.nutritionVitaminD,
      nutritionCalcium: version.nutritionCalcium,
      nutritionIron: version.nutritionIron,
      nutritionPotassium: version.nutritionPotassium,
      nutritionOtherDetails: version.nutritionOtherDetails,
    } satisfies RecipeVersionContent;

    const { possiblyUnusedImageIds } = await prisma.$transaction(
      async (tx) => {
        const linkingRecipesWhere = {
          recipeLinks: {
            some: {
              linkedRecipeId: recipeId,
            },
          },
        };
        const accessLevelsById = await lockRecipesAndGetAccess(
          {
            userId: ctx.session.userId,
            recipeIds: [recipeId],
            alsoLockWhere: linkingRecipesWhere,
          },
          tx,
        );
        const accessLevel = accessLevelsById.get(recipeId);
        if (accessLevel !== "owner" && accessLevel !== "editor") {
          throw new TRPCError({
            message: "Recipe version not found",
            code: "NOT_FOUND",
          });
        }

        const previousRecipe = await getRecipeWithImageIds(recipeId, tx);

        await tx.recipeImage.deleteMany({
          where: {
            recipeId,
          },
        });

        await tx.recipe.update({
          where: {
            id: recipeId,
          },
          data: {
            ...content,
            updatedAt: new Date(),
            recipeImages: {
              createMany: {
                data: version.recipeVersionImages.map(({ imageId, order }) => ({
                  imageId,
                  order,
                })),
              },
            },
          },
        });

        await markRecipesForResync(linkingRecipesWhere, tx);

        return saveRecipeVersionIfChanged(
          { previousRecipe, changedByUserId: ctx.session.userId },
          tx,
        );
      },
      {
        timeout: 30000,
      },
    );

    await enqueueImageDeletionByOwner(possiblyUnusedImageIds).catch((e) => {
      Sentry.captureException(e);
    });

    return {
      id: recipeId,
    };
  });
