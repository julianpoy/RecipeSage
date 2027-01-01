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
ON CONFLICT DO NOTHING;
