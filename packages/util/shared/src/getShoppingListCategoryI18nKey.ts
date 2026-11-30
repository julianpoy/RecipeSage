import { SHOPPING_LIST_CATEGORY_I18N } from "./SHOPPING_LIST_CATEGORY_I18N";

const AUTOMATIC_CATEGORY_PREFIX = "::";

export const getShoppingListCategoryI18nKey = (
  categoryTitle: string | null,
) => {
  if (!categoryTitle) return SHOPPING_LIST_CATEGORY_I18N.uncategorized;
  if (!categoryTitle.startsWith(AUTOMATIC_CATEGORY_PREFIX)) return undefined;

  return (
    SHOPPING_LIST_CATEGORY_I18N[
      categoryTitle.substring(AUTOMATIC_CATEGORY_PREFIX.length)
    ] ?? SHOPPING_LIST_CATEGORY_I18N.uncategorized
  );
};
