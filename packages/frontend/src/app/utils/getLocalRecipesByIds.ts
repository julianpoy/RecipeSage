import type { RecipeSummary } from "@recipesage/prisma";
import { getLocalDb, ObjectStoreName } from "./localDb";

export const getLocalRecipesByIds = async (
  recipeIds: string[],
): Promise<RecipeSummary[]> => {
  if (!recipeIds.length) return [];

  const localDb = await getLocalDb();
  const recipesTx = localDb.transaction(ObjectStoreName.Recipes, "readonly");
  const recipes = await Promise.all(
    recipeIds.map((recipeId) => recipesTx.store.get(recipeId)),
  );
  await recipesTx.done;

  return recipes.flatMap((recipe) => recipe ?? []);
};
