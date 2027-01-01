BEGIN;

SET LOCAL lock_timeout = '5s';

ALTER TABLE "RecipePersonalDetails" ADD CONSTRAINT "RecipePersonalDetails_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE CASCADE ON UPDATE CASCADE NOT VALID;
ALTER TABLE "RecipePersonalDetails" ADD CONSTRAINT "RecipePersonalDetails_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipes"("id") ON DELETE CASCADE ON UPDATE CASCADE NOT VALID;

COMMIT;
