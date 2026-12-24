import { getLabelsWithAccessibleRecipeCounts } from "./getLabelsWithAccessibleRecipeCounts";
import { LabelSummary, labelSummary, prisma } from "@recipesage/prisma";
import { getFriendshipIds } from "./getFriendshipIds";
import { Prisma } from "@recipesage/prisma";
import { resolveRecipeVisibility } from "./resolveRecipeVisibility";

/**
 * Fetches labels for friends, or for a provided list of userIds
 */
export const getVisibleLabels = async (
  contextUserId: string | undefined,
  options: {
    userIds?: string[];
    includeAllFriends?: boolean;
    includeSelf?: boolean;
  },
): Promise<LabelSummary[]> => {
  const includeIds = new Set<string>();
  if (options.userIds) options.userIds.forEach((el) => includeIds.add(el));

  if (contextUserId) {
    const friendships = await getFriendshipIds(contextUserId);
    const friendIds = new Set(friendships.friends);

    if (options.includeAllFriends)
      friendIds.forEach((el) => includeIds.add(el));
    if (options.includeSelf) includeIds.add(contextUserId);
  }

  const visibility = await resolveRecipeVisibility({
    userId: contextUserId,
    userIds: [...includeIds],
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

  const labels = await prisma.label.findMany({
    where: {
      OR: queryFilters,
    },
    ...labelSummary,
    orderBy: {
      title: "asc",
    },
  });

  return contextUserId
    ? getLabelsWithAccessibleRecipeCounts(labels, contextUserId)
    : labels;
};
