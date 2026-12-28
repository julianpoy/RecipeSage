import { Prisma, prisma, type RecipeAccessLevel } from "@recipesage/prisma";
import { getRecipeShareVisibility } from "./getRecipeShareVisibility";
import { recipeVisibilityToPrismaWhere } from "../recipeFilters/recipeVisibilityToPrismaWhere";

export const getRecipeAccessLevelsById = async (
  userId: string,
  recipeIds: string[],
  tx: Prisma.TransactionClient = prisma,
): Promise<Map<string, RecipeAccessLevel>> => {
  const accessLevelsById = new Map<string, RecipeAccessLevel>();
  if (!recipeIds.length) return accessLevelsById;

  const recipes = await tx.recipe.findMany({
    where: {
      id: {
        in: recipeIds,
      },
    },
    select: {
      id: true,
      userId: true,
    },
  });

  const recipesOfOthers = recipes.filter((recipe) => recipe.userId !== userId);
  const ownerUserIds = [
    ...new Set(recipesOfOthers.map((recipe) => recipe.userId)),
  ];

  const getSharedRecipeIds = async (onlyEditable: boolean) => {
    if (!ownerUserIds.length) return new Set<string>();

    const shareFilters = recipeVisibilityToPrismaWhere(
      await getRecipeShareVisibility({
        tx,
        recipientUserId: userId,
        ownerUserIds,
        onlyEditable,
      }),
    );
    if (!shareFilters.length) return new Set<string>();

    const sharedRecipes = await tx.recipe.findMany({
      where: {
        id: {
          in: recipesOfOthers.map((recipe) => recipe.id),
        },
        OR: shareFilters,
      },
      select: {
        id: true,
      },
    });
    return new Set(sharedRecipes.map((recipe) => recipe.id));
  };

  const viewableRecipeIds = await getSharedRecipeIds(false);
  const editableRecipeIds = viewableRecipeIds.size
    ? await getSharedRecipeIds(true)
    : viewableRecipeIds;

  for (const recipe of recipes) {
    if (recipe.userId === userId) {
      accessLevelsById.set(recipe.id, "owner");
    } else if (editableRecipeIds.has(recipe.id)) {
      accessLevelsById.set(recipe.id, "editor");
    } else if (viewableRecipeIds.has(recipe.id)) {
      accessLevelsById.set(recipe.id, "viewer");
    }
  }

  return accessLevelsById;
};
