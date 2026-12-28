INSERT INTO "RecipePersonalDetails" ("id", "userId", "recipeId", "rating", "lastMadeAt")
SELECT gen_random_uuid(), "userId", "id", "rating", "lastMadeAt"
FROM "Recipes"
WHERE "rating" IS NOT NULL OR "lastMadeAt" IS NOT NULL
ON CONFLICT DO NOTHING;
