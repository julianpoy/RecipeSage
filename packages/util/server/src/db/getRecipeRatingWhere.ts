import type { Prisma } from "@recipesage/prisma";

export const getRecipeRatingWhere = (
  userId: string | undefined,
  ratings: (number | null)[],
): Prisma.RecipeWhereInput => {
  const includesUnrated = ratings.includes(null);
  if (!userId) return includesUnrated ? {} : { id: { in: [] } };

  const hasOneOfTheRatings: Prisma.RecipeWhereInput = {
    recipePersonalDetails: {
      some: {
        userId,
        rating: {
          in: ratings.filter(
            (rating): rating is number =>
              rating !== null && Number.isInteger(rating),
          ),
        },
      },
    },
  };
  if (!includesUnrated) return hasOneOfTheRatings;

  return {
    OR: [
      hasOneOfTheRatings,
      {
        recipePersonalDetails: {
          none: {
            userId,
            rating: {
              not: null,
            },
          },
        },
      },
    ],
  };
};
