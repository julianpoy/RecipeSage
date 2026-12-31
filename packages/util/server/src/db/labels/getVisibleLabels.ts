import { LabelSummary, labelSummary, prisma } from "@recipesage/prisma";
import { recipeVisibilityToPrismaWhere } from "../recipeFilters/recipeVisibilityToPrismaWhere";
import {
  isRecipeVisibilityEmpty,
  resolveRecipeVisibility,
} from "../recipeFilters/resolveRecipeVisibility";

/**
 * Fetches labels for a provided list of userIds
 */
export const getVisibleLabels = async (
  contextUserId: string | undefined,
  userIds: string[],
): Promise<LabelSummary[]> => {
  const visibility = await resolveRecipeVisibility({
    userId: contextUserId,
    userIds,
  });

  if (isRecipeVisibilityEmpty(visibility)) return [];

  return prisma.label.findMany({
    where: {
      OR: [
        { userId: { in: visibility.allRecipesUserIds } },
        {
          id: {
            in: visibility.partialShares.flatMap(({ labelIds }) => labelIds),
          },
        },
      ],
    },
    select: {
      ...labelSummary.select,
      _count: {
        select: {
          recipeLabels: {
            where: {
              recipe: {
                OR: recipeVisibilityToPrismaWhere(visibility),
              },
            },
          },
        },
      },
    },
    orderBy: {
      title: "asc",
    },
  });
};
