import { prisma, RecipeShareType } from "@recipesage/prisma";

// TODO(old-apps): Remove together with updateRecipe, which is the only place that uses it
export const getCanFriendsEditRecipe = async (
  ownerUserId: string,
  recipeId: string,
): Promise<boolean> => {
  const recipeShare = await prisma.recipeShare.findFirst({
    where: {
      ownerUserId,
      canEdit: true,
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
      id: true,
    },
  });
  return !!recipeShare;
};
