import { PrismaTransactionClient } from "@recipesage/prisma";

export const getOtherUsersRecipeImageIds = async (
  recipeOwnerUserId: string,
  tx: PrismaTransactionClient,
): Promise<string[]> => {
  const recipe = {
    userId: recipeOwnerUserId,
  };
  const image = {
    OR: [
      {
        userId: null,
      },
      {
        userId: {
          not: recipeOwnerUserId,
        },
      },
    ],
  };

  const recipeImages = await tx.recipeImage.findMany({
    where: {
      recipe,
      image,
    },
    select: {
      imageId: true,
    },
  });
  const recipeVersionImages = await tx.recipeVersionImage.findMany({
    where: {
      recipeVersion: {
        recipe,
      },
      image,
    },
    select: {
      imageId: true,
    },
  });

  return [
    ...new Set(
      [...recipeImages, ...recipeVersionImages].map(({ imageId }) => imageId),
    ),
  ];
};
