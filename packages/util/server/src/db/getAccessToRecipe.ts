import {
  Prisma,
  prisma,
  RecipeShareType,
  type RecipeAccessLevel,
} from "@recipesage/prisma";

export const getAccessToRecipe = async (
  userId: string,
  recipeId: string,
  tx: Prisma.TransactionClient = prisma,
): Promise<RecipeAccessLevel> => {
  const recipe = await tx.recipe.findUnique({
    where: {
      id: recipeId,
    },
    select: {
      userId: true,
    },
  });

  if (!recipe) return "none";
  if (recipe.userId === userId) return "owner";

  const recipeShares = await tx.recipeShare.findMany({
    where: {
      recipientUserId: userId,
      ownerUserId: recipe.userId,
      OR: [
        {
          type: RecipeShareType.ALL_RECIPES,
        },
        {
          recipeId,
        },
        {
          label: {
            recipeLabels: {
              some: {
                recipeId,
              },
            },
          },
        },
      ],
    },
    select: {
      canEdit: true,
    },
  });

  if (!recipeShares.length) return "none";
  return recipeShares.some((recipeShare) => recipeShare.canEdit)
    ? "editor"
    : "viewer";
};
