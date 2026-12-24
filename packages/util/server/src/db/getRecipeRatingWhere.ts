import type { Prisma } from "@recipesage/prisma";

// TODO(ratings-move): Simplify when the owner's rating and lastMadeAt are in RecipePersonalDetails
export const getRecipeRatingWhere = (
  userId: string | undefined,
  ratings: (number | null)[],
): Prisma.RecipeWhereInput => {
  const includesUnrated = ratings.includes(null);
  if (!userId) return includesUnrated ? {} : { id: { in: [] } };

  const isRatedByUser = (
    rating: Prisma.IntNullableFilter,
  ): Prisma.RecipeWhereInput => ({
    OR: [
      { userId, rating },
      { recipePersonalDetails: { some: { userId, rating } } },
    ],
  });
  const isRatedWithOneOfTheRatings = isRatedByUser({
    in: ratings.filter(
      (rating): rating is number => rating !== null && Number.isInteger(rating),
    ),
  });

  return includesUnrated
    ? {
        OR: [isRatedWithOneOfTheRatings, { NOT: isRatedByUser({ not: null }) }],
      }
    : isRatedWithOneOfTheRatings;
};
