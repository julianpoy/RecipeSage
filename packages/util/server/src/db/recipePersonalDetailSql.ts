import { Prisma } from "@recipesage/prisma";

export const recipePersonalDetailSql = (
  userId: string,
  column: Prisma.Sql,
): Prisma.Sql => Prisma.sql`(
  CASE WHEN "Recipes"."userId" = ${userId}::uuid
    THEN "Recipes".${column}
    ELSE (
      SELECT rpd.${column}
      FROM "RecipePersonalDetails" rpd
      WHERE rpd."recipeId" = "Recipes".id
        AND rpd."userId" = ${userId}::uuid
    )
  END
)`;
