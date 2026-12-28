import type { Prisma } from "@recipesage/prisma";

export const getRecipeRatingWhere = (
  userId: string | undefined,
  ratings: (number | null)[],
): Prisma.RecipeWhereInput => {
  const includesUnrated = ratings.includes(null);
  if (!userId) return includesUnrated ? {} : { id: { in: [] } };

  const numericRatings = ratings.filter(
    (rating): rating is number => rating !== null && Number.isInteger(rating),
  );
  if (!includesUnrated) {
    return {
      recipePersonalDetails: {
        some: {
          userId,
          rating: {
            in: numericRatings,
          },
        },
      },
    };
  }

  return {
    recipePersonalDetails: {
      none: {
        userId,
        rating: {
          not: null,
          notIn: numericRatings,
        },
      },
    },
  };
};
