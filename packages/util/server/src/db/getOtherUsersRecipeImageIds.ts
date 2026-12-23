import { PrismaTransactionClient } from "@recipesage/prisma";

export const getOtherUsersRecipeImageIds = async (
  recipeOwnerUserId: string,
  tx: PrismaTransactionClient,
): Promise<string[]> => {
  const images = await tx.image.findMany({
    where: {
      AND: [
        {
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
        },
        {
          OR: [
            {
              recipeImages: {
                some: {
                  recipe: {
                    userId: recipeOwnerUserId,
                  },
                },
              },
            },
            {
              recipeVersionImages: {
                some: {
                  recipeVersion: {
                    recipe: {
                      userId: recipeOwnerUserId,
                    },
                  },
                },
              },
            },
          ],
        },
      ],
    },
    select: {
      id: true,
    },
  });

  return images.map((image) => image.id);
};
