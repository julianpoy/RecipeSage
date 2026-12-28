import { labelSummary, Prisma, prisma } from "@recipesage/prisma";
import { recipeVisibilityToPrismaWhere } from "../recipeFilters/recipeVisibilityToPrismaWhere";
import { getRecipeShareVisibility } from "../recipeShares/getRecipeShareVisibility";

export const getLabelSummaryWithVisibleRecipeCount = async (
  userId: string,
  tx: Prisma.TransactionClient = prisma,
) => {
  const sharedRecipeFilters = recipeVisibilityToPrismaWhere(
    await getRecipeShareVisibility({
      tx,
      recipientUserId: userId,
    }),
  );

  return {
    select: {
      ...labelSummary.select,
      _count: {
        select: {
          recipeLabels: {
            where: {
              recipe: {
                OR: [{ userId }, ...sharedRecipeFilters],
              },
            },
          },
        },
      },
    },
  } satisfies Prisma.LabelFindFirstArgs;
};
