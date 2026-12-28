import {
  Prisma,
  prisma,
  RecipeShareAccessLevel,
  RecipeShareType,
  type RecipeAccessLevel,
  type RecipeShare,
} from "@recipesage/prisma";

const isRecipeShared = (
  recipe: {
    id: string;
    recipeLabels: {
      labelId: string;
    }[];
  },
  share: Pick<RecipeShare, "type" | "recipeId" | "labelId">,
): boolean => {
  switch (share.type) {
    case RecipeShareType.ALL_RECIPES:
      return true;
    case RecipeShareType.LABEL:
      return recipe.recipeLabels.some(
        ({ labelId }) => labelId === share.labelId,
      );
    case RecipeShareType.RECIPE:
      return recipe.id === share.recipeId;
  }
};

export const getRecipeAccessLevelsById = async (
  userId: string,
  recipeIds: string[],
  tx: Prisma.TransactionClient = prisma,
): Promise<Map<string, RecipeAccessLevel>> => {
  const recipes = await tx.recipe.findMany({
    where: {
      id: {
        in: recipeIds,
      },
    },
    select: {
      id: true,
      userId: true,
      recipeLabels: {
        select: {
          labelId: true,
        },
      },
    },
  });
  const otherUserIds = new Set(recipes.map((recipe) => recipe.userId));
  otherUserIds.delete(userId);

  const includesRecipesByType: Record<
    RecipeShareType,
    Prisma.RecipeShareWhereInput
  > = {
    [RecipeShareType.ALL_RECIPES]: {
      type: RecipeShareType.ALL_RECIPES,
    },
    [RecipeShareType.LABEL]: {
      labelId: {
        in: recipes.flatMap((recipe) =>
          recipe.recipeLabels.map(({ labelId }) => labelId),
        ),
      },
    },
    [RecipeShareType.RECIPE]: {
      recipeId: {
        in: recipeIds,
      },
    },
  };
  const recipeShares = otherUserIds.size
    ? await tx.recipeShare.findMany({
        where: {
          recipientUserId: userId,
          ownerUserId: {
            in: [...otherUserIds],
          },
          ownerUser: {
            incomingFriendships: {
              some: {
                userId,
              },
            },
          },
          OR: Object.values(includesRecipesByType),
        },
      })
    : [];

  return new Map(
    recipes.map((recipe): [string, RecipeAccessLevel] => {
      if (recipe.userId === userId) return [recipe.id, "OWNER"];

      const accessLevels = recipeShares
        .filter(
          (share) =>
            share.ownerUserId === recipe.userId &&
            isRecipeShared(recipe, share),
        )
        .map((share) => share.accessLevel);
      if (accessLevels.includes(RecipeShareAccessLevel.EDITOR)) {
        return [recipe.id, "EDITOR"];
      }
      return [recipe.id, accessLevels.length ? "VIEWER" : "PUBLIC"];
    }),
  );
};
