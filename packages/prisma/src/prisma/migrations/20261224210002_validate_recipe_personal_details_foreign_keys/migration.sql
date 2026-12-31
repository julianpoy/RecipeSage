DELETE FROM "RecipePersonalDetails" details
WHERE NOT EXISTS (SELECT 1 FROM "Recipes" recipes WHERE recipes."id" = details."recipeId")
    OR NOT EXISTS (SELECT 1 FROM "Users" users WHERE users."id" = details."userId");

ALTER TABLE "RecipePersonalDetails" VALIDATE CONSTRAINT "RecipePersonalDetails_userId_fkey";
ALTER TABLE "RecipePersonalDetails" VALIDATE CONSTRAINT "RecipePersonalDetails_recipeId_fkey";
