import type { PrismaTransactionClient } from "@recipesage/prisma";

const COPY_RATINGS_MIGRATION =
  "20261224210000_copy_ratings_and_last_made_dates";
const SHARE_PROFILE_ITEMS_MIGRATION =
  "20261223013534_share_friends_only_profile_items";

// TODO(ratings-move): Remove before the old rating and lastMadeAt columns are dropped
export const migrateRemainingRatingsSharesAndFriendships = async (
  tx: PrismaTransactionClient,
) => {
  const updatedRatingCount = await tx.$executeRaw`
    UPDATE "RecipePersonalDetails" details
    SET "rating" = recipes."rating", "lastMadeAt" = recipes."lastMadeAt"
    FROM "Recipes" recipes, "_prisma_migrations" migration
    WHERE migration."migration_name" = ${COPY_RATINGS_MIGRATION}
      AND details."recipeId" = recipes."id"
      AND details."userId" = recipes."userId"
      AND recipes."updatedAt" >= migration."started_at" - INTERVAL '1 minute'
      AND details."createdAt" BETWEEN migration."started_at" - INTERVAL '1 minute' AND migration."finished_at"
      AND details."updatedAt" = details."createdAt"
      AND (details."rating", details."lastMadeAt") IS DISTINCT FROM (recipes."rating", recipes."lastMadeAt")
  `;
  const addedRatingCount = await tx.$executeRaw`
    INSERT INTO "RecipePersonalDetails" ("id", "userId", "recipeId", "rating", "lastMadeAt")
    SELECT gen_random_uuid(), recipes."userId", recipes."id", recipes."rating", recipes."lastMadeAt"
    FROM "Recipes" recipes
    JOIN "Users" users ON users."id" = recipes."userId"
    JOIN "_prisma_migrations" migration ON migration."migration_name" = ${COPY_RATINGS_MIGRATION}
    WHERE recipes."updatedAt" >= migration."started_at" - INTERVAL '1 minute'
      AND (recipes."rating" IS NOT NULL OR recipes."lastMadeAt" IS NOT NULL)
    FOR KEY SHARE OF users, recipes
    ON CONFLICT DO NOTHING
  `;
  const deletedShareCount = await tx.$executeRaw`
    DELETE FROM "RecipeShares" shares
    USING "_prisma_migrations" migration
    WHERE migration."migration_name" = ${SHARE_PROFILE_ITEMS_MIGRATION}
      AND shares."createdAt" BETWEEN migration."started_at" - INTERVAL '1 minute' AND migration."finished_at"
      AND shares."accessLevel" = 'VIEWER'
      AND NOT EXISTS (
        SELECT 1
        FROM "ProfileItems" items
        JOIN "Users" users ON users."id" = items."userId" AND users."enableProfile"
        WHERE items."userId" = shares."ownerUserId"
          AND items."visibility" = 'friends-only'
          AND (
            (shares."type" = 'ALL_RECIPES' AND items."type" = 'all-recipes')
            OR (shares."type" = 'LABEL' AND items."type" = 'label' AND items."labelId" = shares."labelId")
            OR (shares."type" = 'RECIPE' AND items."type" = 'recipe' AND items."recipeId" = shares."recipeId")
          )
      )
  `;
  const addedShareCount = await tx.$executeRaw`
    INSERT INTO "RecipeShares" ("id", "ownerUserId", "recipientUserId", "type", "recipeId", "labelId", "accessLevel")
    SELECT gen_random_uuid(), shares."ownerUserId", shares."recipientUserId", shares."type", shares."recipeId", shares."labelId", 'VIEWER'::"RecipeShareAccessLevel"
    FROM (
      SELECT DISTINCT
        items."userId" AS "ownerUserId",
        outgoing."friendId" AS "recipientUserId",
        CASE items."type"
          WHEN 'all-recipes' THEN 'ALL_RECIPES'::"RecipeShareType"
          WHEN 'label' THEN 'LABEL'::"RecipeShareType"
          ELSE 'RECIPE'::"RecipeShareType"
        END AS "type",
        recipes."id" AS "recipeId",
        labels."id" AS "labelId"
      FROM "ProfileItems" items
      JOIN "_prisma_migrations" migration ON migration."migration_name" = ${SHARE_PROFILE_ITEMS_MIGRATION}
      JOIN "Users" users ON users."id" = items."userId" AND users."enableProfile"
      JOIN "Friendships" outgoing ON outgoing."userId" = items."userId"
      JOIN "Friendships" incoming ON incoming."userId" = outgoing."friendId" AND incoming."friendId" = outgoing."userId"
      LEFT JOIN "Recipes" recipes ON items."type" = 'recipe' AND recipes."id" = items."recipeId" AND recipes."userId" = items."userId"
      LEFT JOIN "Labels" labels ON items."type" = 'label' AND labels."id" = items."labelId" AND labels."userId" = items."userId"
      WHERE items."visibility" = 'friends-only'
        AND (
          items."createdAt" >= migration."started_at"
          OR (
            outgoing."sharesFriendsOnlyItemsWhenAccepted"
            AND incoming."sharesFriendsOnlyItemsWhenAccepted"
            AND GREATEST(outgoing."createdAt", incoming."createdAt") >= migration."started_at"
          )
        )
        AND outgoing."friendId" <> items."userId"
        AND (
          items."type" = 'all-recipes'
          OR recipes."id" IS NOT NULL
          OR labels."id" IS NOT NULL
        )
    ) shares
    ON CONFLICT DO NOTHING
  `;
  const addedFriendshipCount = await tx.$executeRaw`
    INSERT INTO "Friendships" ("id", "userId", "friendId", "createdAt", "updatedAt", "sharesFriendsOnlyItemsWhenAccepted")
    SELECT gen_random_uuid(), pairs."userId", pairs."friendId", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, false
    FROM (
      SELECT lists."userId", collaborators."userId" AS "friendId"
      FROM "ShoppingLists" lists
      JOIN "ShoppingList_Collaborators" collaborators ON collaborators."shoppingListId" = lists."id"
      UNION
      SELECT collaborators."userId", lists."userId" AS "friendId"
      FROM "ShoppingLists" lists
      JOIN "ShoppingList_Collaborators" collaborators ON collaborators."shoppingListId" = lists."id"
      UNION
      SELECT plans."userId", collaborators."userId" AS "friendId"
      FROM "MealPlans" plans
      JOIN "MealPlan_Collaborators" collaborators ON collaborators."mealPlanId" = plans."id"
      UNION
      SELECT collaborators."userId", plans."userId" AS "friendId"
      FROM "MealPlans" plans
      JOIN "MealPlan_Collaborators" collaborators ON collaborators."mealPlanId" = plans."id"
    ) pairs
    JOIN "Users" users ON users."id" = pairs."userId"
    JOIN "Users" friends ON friends."id" = pairs."friendId"
    WHERE pairs."userId" <> pairs."friendId"
      AND NOT EXISTS (
        SELECT 1
        FROM "UserBlocks" blocks
        WHERE (blocks."blockerUserId", blocks."blockedUserId") IN (
          (pairs."userId", pairs."friendId"),
          (pairs."friendId", pairs."userId")
        )
      )
    FOR KEY SHARE OF users, friends
    ON CONFLICT DO NOTHING
  `;
  const recipesToResync = await tx.$queryRaw<{ id: string }[]>`
    SELECT recipes."id"
    FROM "Recipes" recipes
    JOIN "_prisma_migrations" migration ON migration."migration_name" = ${COPY_RATINGS_MIGRATION}
    WHERE recipes."updatedAt" >= migration."started_at" - INTERVAL '1 minute'
      AND recipes."syncUpdatedAt" < recipes."updatedAt"
  `;
  const resyncedRecipeCount = await tx.$executeRaw`
    UPDATE "Recipes"
    SET "syncUpdatedAt" = CURRENT_TIMESTAMP
    WHERE "id" = ANY(${recipesToResync.map(({ id }) => id)}::uuid[])
  `;

  console.log(
    `Ratings and last made dates: ${updatedRatingCount} updated, ${addedRatingCount} added. Shares: ${deletedShareCount} ended, ${addedShareCount} added. Friendships: ${addedFriendshipCount} added. Recipes marked for offline sync: ${resyncedRecipeCount}.`,
  );
};
