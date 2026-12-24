import {
  Prisma,
  prisma,
  recipeSummaryLite,
  type RecipeSummaryLite,
} from "@recipesage/prisma";
import { getSharedRecipeIds } from "./getSharedRecipeIds";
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

  const sharedRecipeIds = await getSharedRecipeIds(
    userId,
    recipes.map((recipe) => recipe.id),
    tx,
  );
  if (!sharedRecipeIds.size) return recipes;
  const recipeIds = [...sharedRecipeIds];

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
    if (!sharedRecipeIds.has(recipe.id)) return recipe;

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
