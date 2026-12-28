import { RecipeShareAccessLevel, RecipeShareType } from "@recipesage/prisma";

export function recipeShareFactory(args: {
  ownerUserId: string;
  recipientUserId: string;
  accessLevel?: RecipeShareAccessLevel;
  labelId?: string;
  recipeId?: string;
}) {
  const type = args.labelId
    ? RecipeShareType.LABEL
    : args.recipeId
      ? RecipeShareType.RECIPE
      : RecipeShareType.ALL_RECIPES;

  return {
    accessLevel: RecipeShareAccessLevel.VIEWER,
    ...args,
    type,
  };
}
