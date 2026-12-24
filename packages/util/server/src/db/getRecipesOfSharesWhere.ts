import { Prisma, type RecipeShare } from "@recipesage/prisma";

export const getRecipesOfSharesWhere = (
  recipeShares: Pick<RecipeShare, "recipeId" | "labelId">[],
): Prisma.RecipeWhereInput => {
  const isSharingAll = recipeShares.some(
    ({ recipeId, labelId }) => !recipeId && !labelId,
  );
  if (isSharingAll) return {};

  return {
    OR: [
      {
        id: {
          in: recipeShares.flatMap(({ recipeId }) => recipeId ?? []),
        },
      },
      {
        recipeLabels: {
          some: {
            labelId: {
              in: recipeShares.flatMap(({ labelId }) => labelId ?? []),
            },
          },
        },
      },
    ],
  };
};
