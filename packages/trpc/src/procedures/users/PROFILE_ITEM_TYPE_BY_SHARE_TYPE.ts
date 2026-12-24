import { RecipeShareType, type ProfileItemType } from "@recipesage/prisma";

export const PROFILE_ITEM_TYPE_BY_SHARE_TYPE: Record<
  RecipeShareType,
  ProfileItemType
> = {
  [RecipeShareType.ALL_RECIPES]: "all-recipes",
  [RecipeShareType.LABEL]: "label",
  [RecipeShareType.RECIPE]: "recipe",
};
