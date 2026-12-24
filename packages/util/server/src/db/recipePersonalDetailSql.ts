import { Prisma } from "@recipesage/prisma";

// TODO(ratings-move): Simplify when the owner's rating and lastMadeAt are in RecipePersonalDetails
export const recipePersonalDetailSql = (
  userId: string | undefined,
  column: Prisma.Sql,
): Prisma.Sql => Prisma.sql`(
  CASE WHEN "Recipes"."userId" = ${userId ?? null}::uuid
    THEN "Recipes".${column}
    ELSE (
      SELECT rpd.${column}
      FROM "RecipePersonalDetails" rpd
      WHERE rpd."recipeId" = "Recipes".id
        AND rpd."userId" = ${userId ?? null}::uuid
    )
  END
)`;
