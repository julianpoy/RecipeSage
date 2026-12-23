import { Prisma, prisma } from "@recipesage/prisma";
import { getRecipeConstraintsSql } from "./getRecipeConstraintsSql";
import type { RecipeConstraints } from "./recipeConstraints";
import { recipePersonalDetailSql } from "./recipePersonalDetailSql";

export const getRecipeIdsByLastMadeAt = async (args: {
  constraints: RecipeConstraints;
  userId: string;
  orderDirection: "asc" | "desc";
  offset: number;
  limit: number;
}): Promise<string[]> => {
  const { constraints, userId, orderDirection, offset, limit } = args;

  const constraintsSql = await getRecipeConstraintsSql(constraints);
  if (!constraintsSql) return [];

  const direction =
    orderDirection === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;

  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "Recipes".id
    FROM "Recipes"
    WHERE ${constraintsSql}
    ORDER BY ${recipePersonalDetailSql(userId, Prisma.sql`"lastMadeAt"`)} ${direction} NULLS LAST, "Recipes".id ASC
    LIMIT ${limit}
    OFFSET ${offset}
  `;

  return rows.map((row) => row.id);
};
