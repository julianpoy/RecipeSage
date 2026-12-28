import { PrismaTransactionClient } from "@recipesage/prisma";
import {
  getChangedRecipeSections,
  type RecipeVersionContent,
} from "../../general/recipeVersions/getChangedRecipeSections";
import {
  getRecipeWithImageIds,
  type RecipeWithImageIds,
} from "../recipes/getRecipeWithImageIds";

export const MAX_VERSIONS_PER_RECIPE = 50;

const deleteExcessRecipeVersions = async (
  recipeId: string,
  tx: PrismaTransactionClient,
) => {
  const excessVersions = await tx.recipeVersion.findMany({
    where: {
      recipeId,
    },
    orderBy: {
      replacedAt: "desc",
    },
    skip: MAX_VERSIONS_PER_RECIPE,
    select: {
      id: true,
      recipeVersionImages: {
        select: {
          imageId: true,
        },
      },
    },
  });
  if (!excessVersions.length) return { deletedVersionImageIds: [] };

  await tx.recipeVersion.deleteMany({
    where: {
      id: {
        in: excessVersions.map((version) => version.id),
      },
    },
  });

  return {
    deletedVersionImageIds: excessVersions.flatMap((version) =>
      version.recipeVersionImages.map((versionImage) => versionImage.imageId),
    ),
  };
};

export const saveRecipeVersionIfChanged = async (
  {
    previousRecipe,
    changedByUserId,
  }: {
    previousRecipe: RecipeWithImageIds;
    changedByUserId: string;
  },
  tx: PrismaTransactionClient,
) => {
  const currentRecipe = await getRecipeWithImageIds(previousRecipe.id, tx);

  const changedSections = getChangedRecipeSections(
    previousRecipe,
    currentRecipe,
  );
  if (!changedSections.length) return { possiblyUnusedImageIds: [] };

  const content = {
    title: previousRecipe.title,
    description: previousRecipe.description,
    yield: previousRecipe.yield,
    activeTime: previousRecipe.activeTime,
    totalTime: previousRecipe.totalTime,
    source: previousRecipe.source,
    url: previousRecipe.url,
    notes: previousRecipe.notes,
    ingredients: previousRecipe.ingredients,
    instructions: previousRecipe.instructions,
    nutritionServingSize: previousRecipe.nutritionServingSize,
    nutritionCalories: previousRecipe.nutritionCalories,
    nutritionTotalFat: previousRecipe.nutritionTotalFat,
    nutritionSaturatedFat: previousRecipe.nutritionSaturatedFat,
    nutritionTransFat: previousRecipe.nutritionTransFat,
    nutritionPolyunsaturatedFat: previousRecipe.nutritionPolyunsaturatedFat,
    nutritionMonounsaturatedFat: previousRecipe.nutritionMonounsaturatedFat,
    nutritionCholesterol: previousRecipe.nutritionCholesterol,
    nutritionSodium: previousRecipe.nutritionSodium,
    nutritionTotalCarbs: previousRecipe.nutritionTotalCarbs,
    nutritionDietaryFiber: previousRecipe.nutritionDietaryFiber,
    nutritionTotalSugars: previousRecipe.nutritionTotalSugars,
    nutritionAddedSugars: previousRecipe.nutritionAddedSugars,
    nutritionProtein: previousRecipe.nutritionProtein,
    nutritionVitaminD: previousRecipe.nutritionVitaminD,
    nutritionCalcium: previousRecipe.nutritionCalcium,
    nutritionIron: previousRecipe.nutritionIron,
    nutritionPotassium: previousRecipe.nutritionPotassium,
    nutritionOtherDetails: previousRecipe.nutritionOtherDetails,
  } satisfies RecipeVersionContent;

  await tx.recipeVersion.create({
    data: {
      ...content,
      recipeId: previousRecipe.id,
      changedByUserId,
      changedSections,
      recipeVersionImages: {
        createMany: {
          data: previousRecipe.imageIds.map((imageId, order) => ({
            imageId,
            order,
          })),
        },
      },
    },
  });

  const { deletedVersionImageIds } = await deleteExcessRecipeVersions(
    previousRecipe.id,
    tx,
  );
  const usedImageIds = new Set([
    ...previousRecipe.imageIds,
    ...currentRecipe.imageIds,
  ]);

  return {
    possiblyUnusedImageIds: deletedVersionImageIds.filter(
      (imageId) => !usedImageIds.has(imageId),
    ),
  };
};
