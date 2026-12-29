import { labelSummary, Prisma, prisma } from "@recipesage/prisma";
import { recipeVisibilityToPrismaWhere } from "../recipeFilters/recipeVisibilityToPrismaWhere";
import { getRecipeVisibilityFromShares } from "../recipeShares/getRecipeVisibilityFromShares";

export const getLabelSummarySelectWithVisibleRecipeCount = async (
  userId: string,
  tx: Prisma.TransactionClient = prisma,
) => {
  const sharedRecipeFilters = recipeVisibilityToPrismaWhere(
    await getRecipeVisibilityFromShares({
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
