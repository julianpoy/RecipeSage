import { Prisma, prisma, type Recipe } from "@recipesage/prisma";
import { recipeVisibilityToPrismaWhere } from "./recipeVisibilityToPrismaWhere";
import { resolveRecipeVisibility } from "./resolveRecipeVisibility";

export const getPubliclyVisibleRecipeIds = async (
  recipes: Pick<Recipe, "id" | "userId">[],
  tx: Prisma.TransactionClient = prisma,
): Promise<Set<string>> => {
  if (!recipes.length) return new Set();

  const visibilityFilters = recipeVisibilityToPrismaWhere(
    await resolveRecipeVisibility({
      tx,
      userIds: [...new Set(recipes.map((recipe) => recipe.userId))],
    }),
  );
  if (!visibilityFilters.length) return new Set();

  const visibleRecipes = await tx.recipe.findMany({
    where: {
      id: {
        in: recipes.map((recipe) => recipe.id),
      },
      OR: visibilityFilters,
    },
    select: {
      id: true,
    },
  });

  return new Set(visibleRecipes.map((recipe) => recipe.id));
};
