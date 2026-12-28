import { Prisma, prisma } from "@recipesage/prisma";
import { getRecipeConstraintsSql } from "./getRecipeConstraintsSql";
import type { RecipeConstraints } from "./recipeConstraints";

export const getRecipeIdsByLastMadeAt = async (args: {
  constraints: RecipeConstraints;
  orderDirection: "asc" | "desc";
  offset: number;
  limit: number;
}): Promise<string[]> => {
  const { constraints, orderDirection, offset, limit } = args;

  const constraintsSql = await getRecipeConstraintsSql(constraints);
  if (!constraintsSql) return [];

  const direction =
    orderDirection === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;

  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "Recipes".id
    FROM "Recipes"
    LEFT JOIN "RecipePersonalDetails" rpd
      ON rpd."recipeId" = "Recipes".id
      AND rpd."userId" = ${constraints.sessionUserId ?? null}::uuid
    WHERE ${constraintsSql}
    ORDER BY rpd."lastMadeAt" ${direction} NULLS LAST, "Recipes".id ASC
    LIMIT ${limit}
    OFFSET ${offset}
  `;

  return rows.map((row) => row.id);
};
