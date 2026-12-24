import { Prisma, prisma } from "@recipesage/prisma";
import type { RecipeConstraints } from "./recipeConstraints";

export const getUserIdsByLabelTitle = async (
  constraints: Pick<
    RecipeConstraints,
    "labels" | "userIds" | "personalDataUserId" | "useOwnerLabels"
  >,
  tx: Prisma.TransactionClient = prisma,
): Promise<Map<string, string[]>> => {
  const { userIds, personalDataUserId, useOwnerLabels } = constraints;
  const titles =
    constraints.labels?.filter((title) => title !== "unlabeled") ?? [];
  if (!titles.length || !personalDataUserId || useOwnerLabels) {
    return new Map(titles.map((title) => [title, userIds]));
  }

  const personalLabels = await tx.label.findMany({
    where: {
      userId: personalDataUserId,
      title: {
        in: titles,
      },
    },
    select: {
      title: true,
    },
  });
  const personalTitles = new Set(personalLabels.map((label) => label.title));
  return new Map(
    titles.map((title) => [
      title,
      personalTitles.has(title) ? [personalDataUserId] : userIds,
    ]),
  );
};
