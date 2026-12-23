import { RecipeShareType } from "@recipesage/prisma";

export function recipeShareFactory(args: {
  ownerUserId: string;
  recipientUserId: string;
  canEdit?: boolean;
  labelId?: string;
  recipeId?: string;
}) {
  const type = args.labelId
    ? RecipeShareType.LABEL
    : args.recipeId
      ? RecipeShareType.RECIPE
      : RecipeShareType.ALL_RECIPES;

  return {
    ...args,
    type,
  };
}
