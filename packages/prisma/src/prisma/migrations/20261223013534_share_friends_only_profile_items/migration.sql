DO $$
BEGIN
    LOOP
        BEGIN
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
                JOIN "Users" users ON users."id" = items."userId" AND users."enableProfile"
                JOIN "Friendships" outgoing ON outgoing."userId" = items."userId"
                JOIN "Friendships" incoming ON incoming."userId" = outgoing."friendId" AND incoming."friendId" = outgoing."userId"
                LEFT JOIN "Recipes" recipes ON items."type" = 'recipe' AND recipes."id" = items."recipeId" AND recipes."userId" = items."userId"
                LEFT JOIN "Labels" labels ON items."type" = 'label' AND labels."id" = items."labelId" AND labels."userId" = items."userId"
                WHERE items."visibility" = 'friends-only'
                    AND outgoing."friendId" <> items."userId"
                    AND (
                        items."type" = 'all-recipes'
                        OR recipes."id" IS NOT NULL
                        OR labels."id" IS NOT NULL
                    )
            ) shares
            ON CONFLICT DO NOTHING;
            EXIT;
        EXCEPTION WHEN foreign_key_violation OR deadlock_detected THEN
            RAISE NOTICE 'A row was deleted during the copy, trying again';
        END;
    END LOOP;
END $$;
