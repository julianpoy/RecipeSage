import { Prisma, prisma } from "@recipesage/prisma";
import { type NutritionRange } from "@recipesage/prisma";
import { type RecipeConstraints } from "./recipeConstraints";
import {
  isRecipeVisibilityEmpty,
  resolveRecipeVisibility,
} from "./resolveRecipeVisibility";
import { recipeVisibilityToSql } from "./recipeVisibilityToSql";

export const getRecipeConstraintsSql = async (
  constraints: RecipeConstraints,
  tx: Prisma.TransactionClient = prisma,
): Promise<Prisma.Sql | null> => {
  const {
    sessionUserId,
    folder,
    recipeIds,
    labelFilter,
    ratings,
    nutritionFilter,
  } = constraints;

  const userIds =
    folder === "inbox"
      ? constraints.userIds.filter((userId) => userId === sessionUserId)
      : constraints.userIds;
  const labelTitles =
    labelFilter?.titles.filter((title) => title !== "unlabeled") ?? [];
  const mustBeUnlabeled = !!labelFilter?.titles.includes("unlabeled");

  const visibility = await resolveRecipeVisibility({
    tx,
    userId: sessionUserId,
    userIds,
  });

  if (isRecipeVisibilityEmpty(visibility)) return null;

  const conditions: Prisma.Sql[] = [recipeVisibilityToSql(visibility)];

  if (folder) {
    conditions.push(Prisma.sql`"Recipes".folder = ${folder}`);
  }

  if (recipeIds) {
    conditions.push(Prisma.sql`"Recipes".id = ANY(${recipeIds}::uuid[])`);
  }

  if (ratings?.length) {
    const sessionUserDetailsSql = Prisma.sql`
      SELECT 1
      FROM "RecipePersonalDetails" rpd
      WHERE rpd."recipeId" = "Recipes".id
        AND rpd."userId" = ${sessionUserId ?? null}::uuid
    `;
    const numericRatings = ratings.filter(
      (rating): rating is number => rating !== null && Number.isInteger(rating),
    );
    conditions.push(
      ratings.includes(null)
        ? Prisma.sql`NOT EXISTS (
            ${sessionUserDetailsSql}
            AND rpd.rating IS NOT NULL
            AND rpd.rating <> ALL(${numericRatings}::int[])
          )`
        : Prisma.sql`EXISTS (
            ${sessionUserDetailsSql}
            AND rpd.rating = ANY(${numericRatings}::int[])
          )`,
    );
  }

  const addNutritionFilter = (
    range: NutritionRange | undefined,
    column: Prisma.Sql,
  ) => {
    if (!range) return;
    const hasRange = range.min != null || range.max != null;
    if (!hasRange && !range.matchMissing) return;
    const ors: Prisma.Sql[] = [];
    if (hasRange) {
      const bounds: Prisma.Sql[] = [];
      if (range.min != null) bounds.push(Prisma.sql`${column} >= ${range.min}`);
      if (range.max != null) bounds.push(Prisma.sql`${column} <= ${range.max}`);
      ors.push(Prisma.sql`(${Prisma.join(bounds, " AND ")})`);
    }
    if (range.matchMissing) {
      ors.push(Prisma.sql`${column} IS NULL`);
    }
    conditions.push(Prisma.sql`(${Prisma.join(ors, " OR ")})`);
  };

  addNutritionFilter(
    nutritionFilter?.calories,
    Prisma.sql`"Recipes"."nutritionCalories"`,
  );
  addNutritionFilter(
    nutritionFilter?.protein,
    Prisma.sql`"Recipes"."nutritionProtein"`,
  );
  addNutritionFilter(
    nutritionFilter?.totalCarbs,
    Prisma.sql`"Recipes"."nutritionTotalCarbs"`,
  );
  addNutritionFilter(
    nutritionFilter?.dietaryFiber,
    Prisma.sql`"Recipes"."nutritionDietaryFiber"`,
  );
  addNutritionFilter(
    nutritionFilter?.totalFat,
    Prisma.sql`"Recipes"."nutritionTotalFat"`,
  );
  addNutritionFilter(
    nutritionFilter?.saturatedFat,
    Prisma.sql`"Recipes"."nutritionSaturatedFat"`,
  );
  addNutritionFilter(
    nutritionFilter?.sodium,
    Prisma.sql`"Recipes"."nutritionSodium"`,
  );

  const addLabelFilter = (
    getLabelSql: (labelCondition: Prisma.Sql) => Prisma.Sql,
  ) => {
    if (labelFilter?.labelOwner === "recipeOwner") {
      const conditionsByUser = [
        ...visibility.allRecipesUserIds.map(
          (userId) =>
            Prisma.sql`("Recipes"."userId" = ${userId}::uuid AND ${getLabelSql(Prisma.sql`l."userId" = ${userId}::uuid`)})`,
        ),
        ...visibility.partialShares.map(
          ({ userId, labelIds }) =>
            Prisma.sql`("Recipes"."userId" = ${userId}::uuid AND ${getLabelSql(Prisma.sql`l.id = ANY(${labelIds}::uuid[])`)})`,
        ),
      ];
      conditions.push(Prisma.sql`(${Prisma.join(conditionsByUser, " OR ")})`);
    } else {
      conditions.push(
        getLabelSql(Prisma.sql`l."userId" = ${sessionUserId ?? null}::uuid`),
      );
    }
  };

  if (mustBeUnlabeled) {
    addLabelFilter(
      (labelCondition) => Prisma.sql`NOT EXISTS (
      SELECT 1
      FROM "Recipe_Labels" rl
      JOIN "Labels" l ON l.id = rl."labelId"
      WHERE rl."recipeId" = "Recipes".id
        AND ${labelCondition}
    )`,
    );
  }

  if (labelTitles.length) {
    const labelTitleGroups = labelFilter?.mustMatchAll
      ? labelTitles.map((title) => [title])
      : [labelTitles];
    for (const labelTitleGroup of labelTitleGroups) {
      addLabelFilter(
        (labelCondition) => Prisma.sql`EXISTS (
        SELECT 1
        FROM "Recipe_Labels" rl
        JOIN "Labels" l ON l.id = rl."labelId"
        WHERE rl."recipeId" = "Recipes".id
          AND ${labelCondition}
          AND l.title = ANY(${labelTitleGroup}::text[])
      )`,
      );
    }
  }

  return Prisma.sql`(${Prisma.join(conditions, " AND ")})`;
};
