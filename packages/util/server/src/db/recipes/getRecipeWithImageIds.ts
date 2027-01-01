import { PrismaTransactionClient } from "@recipesage/prisma";

export const getRecipeWithImageIds = async (
  recipeId: string,
  tx: PrismaTransactionClient,
) => {
  const { recipeImages, ...recipe } = await tx.recipe.findUniqueOrThrow({
    where: {
      id: recipeId,
    },
    include: {
      recipeImages: {
        select: {
          imageId: true,
        },
        orderBy: {
          order: "asc",
        },
      },
    },
  });

  return {
    ...recipe,
    imageIds: recipeImages.map((recipeImage) => recipeImage.imageId),
  };
};

export type RecipeWithImageIds = Awaited<
  ReturnType<typeof getRecipeWithImageIds>
>;
