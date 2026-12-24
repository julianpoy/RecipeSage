import {
  Prisma,
  prisma,
  recipeSummaryLite,
  type RecipeSummaryLite,
} from "@recipesage/prisma";
import { getRecipePersonalDetailsById } from "./getRecipePersonalDetailsById";

export const personalizeRecipeSummaryLites = async (
  recipes: RecipeSummaryLite[],
  userId: string,
  options: {
    tx?: Prisma.TransactionClient;
    useOwnerLabels?: boolean;
  } = {},
): Promise<RecipeSummaryLite[]> => {
  const { tx = prisma, useOwnerLabels } = options;

  const recipeIds = recipes
    .filter((recipe) => recipe.userId !== userId)
    .map((recipe) => recipe.id);
  if (!recipeIds.length) return recipes;

  const [personalDetailsById, personalRecipeLabels] = await Promise.all([
    getRecipePersonalDetailsById(userId, recipeIds, tx),
    tx.recipeLabel.findMany({
      where: {
        recipeId: {
          in: recipeIds,
        },
        label: {
          userId,
        },
      },
      select: {
        ...recipeSummaryLite.select.recipeLabels.select,
        recipeId: true,
      },
    }),
  ]);

  return recipes.map((recipe) => {
    if (recipe.userId === userId) return recipe;

    const personalDetails = personalDetailsById.get(recipe.id);
    return {
      ...recipe,
      rating: personalDetails?.rating ?? null,
      lastMadeAt: personalDetails?.lastMadeAt ?? null,
      recipeLabels: useOwnerLabels
        ? recipe.recipeLabels
        : personalRecipeLabels.filter(
            (recipeLabel) => recipeLabel.recipeId === recipe.id,
          ),
    };
  });
};
