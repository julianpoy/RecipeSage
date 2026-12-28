import { Prisma, prisma, type LabelSummary } from "@recipesage/prisma";
import { getRecipeShareVisibility } from "../recipeShares/getRecipeShareVisibility";
import { recipeVisibilityToPrismaWhere } from "../recipeFilters/recipeVisibilityToPrismaWhere";

export const getLabelsWithAccessibleRecipeCounts = async (
  labels: LabelSummary[],
  userId: string,
  tx: Prisma.TransactionClient = prisma,
): Promise<LabelSummary[]> => {
  const sharedWithUserFilters = recipeVisibilityToPrismaWhere(
    await getRecipeShareVisibility({
      tx,
      recipientUserId: userId,
    }),
  );
  const inaccessibleRecipeCounts = await tx.recipeLabel.groupBy({
    by: ["labelId"],
    where: {
      labelId: {
        in: labels.map((label) => label.id),
      },
      label: {
        userId,
      },
      recipe: {
        userId: {
          not: userId,
        },
        NOT: sharedWithUserFilters,
      },
    },
    _count: true,
  });
  const inaccessibleRecipeCountByLabelId = new Map(
    inaccessibleRecipeCounts.map(({ labelId, _count }) => [labelId, _count]),
  );

  return labels.map((label) => ({
    ...label,
    _count: {
      recipeLabels:
        label._count.recipeLabels -
        (inaccessibleRecipeCountByLabelId.get(label.id) ?? 0),
    },
  }));
};
