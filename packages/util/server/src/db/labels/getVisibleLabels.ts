import { LabelSummary, labelSummary, prisma } from "@recipesage/prisma";
import { Prisma } from "@recipesage/prisma";
import { recipeVisibilityToPrismaWhere } from "../recipeFilters/recipeVisibilityToPrismaWhere";
import { resolveRecipeVisibility } from "../recipeFilters/resolveRecipeVisibility";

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

  const queryFilters: Prisma.LabelWhereInput[] = [];
  for (const {
    userId,
    labelIds: sharedLabelIds,
    recipeIds: sharedRecipeIds,
  } of visibility.partialShares) {
    const userOrFilters: Prisma.LabelWhereInput[] = [];

    if (sharedLabelIds.length) {
      userOrFilters.push({ id: { in: sharedLabelIds } });
      // Includes labels not just explicitly shared, but labels attached to any shared recipes within an explicitly shared label.
      userOrFilters.push({
        recipeLabels: {
          some: {
            recipe: {
              recipeLabels: {
                some: {
                  labelId: { in: sharedLabelIds },
                },
              },
            },
          },
        },
      });
    }

    if (sharedRecipeIds.length) {
      userOrFilters.push({
        recipeLabels: {
          some: {
            recipeId: { in: sharedRecipeIds },
          },
        },
      });
    }

    if (userOrFilters.length) {
      queryFilters.push({
        userId,
        OR: userOrFilters,
      });
    }
  }

  if (visibility.allRecipesUserIds.length) {
    queryFilters.push({ userId: { in: visibility.allRecipesUserIds } });
  }

  if (!queryFilters.length) return [];

  return prisma.label.findMany({
    where: {
      OR: queryFilters,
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
