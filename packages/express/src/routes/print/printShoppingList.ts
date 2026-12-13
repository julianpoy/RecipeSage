import {
  prisma,
  PrintTokenResourceType,
  ShoppingListItemSummary,
  shoppingListSummaryWithItems,
} from "@recipesage/prisma";
import { z } from "zod";
import {
  getAccessToShoppingList,
  ShoppingListAccessLevel,
} from "@recipesage/util/server/db";
import { NotFoundError } from "../../errors";
import { AuthenticationEnforcement } from "../../authenticationEnforcement";
import { defineHandler } from "../../defineHandler";
import {
  formatDateUTC,
  formatDateUTCLocalized,
  getRequestLanguage,
  getShoppingListItemGroupTitles,
  translate,
} from "@recipesage/util/server/general";
import {
  getLanguageDirection,
  getShoppingListCategoryI18nKey,
  getShoppingListItemGroupings,
  SHOPPING_LIST_CATEGORY_I18N,
  ShoppingListSortOptions,
} from "@recipesage/util/shared";

const schema = {
  query: z.object({
    version: z.string(),
    printToken: z.string().optional(),
    groupCategories: z.string().optional(),
    groupSimilar: z.string().optional(),
    sortBy: z.enum(ShoppingListSortOptions).optional(),
    preferredLanguage: z.string().optional(),
    today: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  }),
  params: z.object({
    shoppingListId: z.string(),
  }),
};

export const printShoppingListHandler = defineHandler(
  {
    schema,
    authentication: AuthenticationEnforcement.Required,
    printableResource: (params) => ({
      resourceType: PrintTokenResourceType.SHOPPING_LIST,
      resourceId: params.shoppingListId,
    }),
  },
  async (req, res) => {
    const shoppingList = await prisma.shoppingList.findUnique({
      where: {
        id: req.params.shoppingListId,
      },
      ...shoppingListSummaryWithItems,
    });

    const access = await getAccessToShoppingList(
      res.locals.session.userId,
      req.params.shoppingListId,
    );

    if (!shoppingList || access.level === ShoppingListAccessLevel.None) {
      throw new NotFoundError(
        "Shopping list not found or you do not have access",
      );
    }

    const language = getRequestLanguage(req);

    const itemSummaries = getShoppingListItemGroupTitles(
      shoppingList.items.filter((item) => !item.completed),
      language,
    ) satisfies ShoppingListItemSummary[];
    const uncategorizedTitle = await translate(
      language,
      SHOPPING_LIST_CATEGORY_I18N.uncategorized,
    );

    const itemSummariesTranslated = await Promise.all(
      itemSummaries.map(async (el) => {
        const categoryI18nKey = getShoppingListCategoryI18nKey(
          el.categoryTitle,
        );
        return {
          ...el,
          categoryTitle: categoryI18nKey
            ? await translate(language, categoryI18nKey)
            : el.categoryTitle,
        };
      }),
    );

    const {
      items,
      groupTitles,
      categoryTitles,
      itemsByGroupTitle,
      itemsByCategoryTitle,
      groupsByCategoryTitle,
    } = getShoppingListItemGroupings(
      itemSummariesTranslated,
      req.query.sortBy || ShoppingListSortOptions.TitleDesc,
      uncategorizedTitle,
      shoppingList.categoryOrder,
    );

    res.render("shoppinglist-default", {
      title: shoppingList.title,
      items,
      groupTitles,
      categoryTitles,
      itemsByGroupTitle,
      itemsByCategoryTitle,
      groupsByCategoryTitle,
      printedOn: await translate(language, "generic.printedOn", {
        date: formatDateUTCLocalized(
          req.query.today || formatDateUTC(new Date()),
          language,
        ),
      }),
      language,
      direction: getLanguageDirection(language),
      modifiers: {
        groupCategories: req.query.groupCategories === "true",
        groupSimilar: req.query.groupSimilar === "true",
      },
    });
  },
);
