import { z } from "zod";
import {
  CREATE_SHOPPING_LIST_ITEMS_PAGINATION_LIMIT,
  DELETE_SHOPPING_LIST_ITEMS_PAGINATION_LIMIT,
  getShoppingListCategoryI18nKey,
  SHOPPING_LIST_ITEMS_TITLE_LENGTH_LIMIT,
  SHOPPING_LIST_TITLE_LENGTH_LIMIT,
  UPDATE_SHOPPING_LIST_ITEMS_PAGINATION_LIMIT,
} from "@recipesage/util/shared";
import { getAppUrl, translate } from "@recipesage/util/server/general";
import type { McpToolContext } from "../McpToolContext";
import { runMcpTool } from "../runMcpTool";

const shoppingListIdSchema = z.uuid().describe("The shopping list ID");
const shoppingListTitleSchema = z
  .string()
  .trim()
  .min(1)
  .max(SHOPPING_LIST_TITLE_LENGTH_LIMIT);
const shoppingListItemTitleSchema = z
  .string()
  .trim()
  .min(1)
  .max(SHOPPING_LIST_ITEMS_TITLE_LENGTH_LIMIT);

const categoryTitleSchema = z
  .string()
  .trim()
  .min(1)
  .describe(
    'The aisle or category to file the item under. Built-in categories start with "::", such as "::dairy". To keep a built-in category, pass the categoryTitle from get_shopping_list_items unchanged. Any other text creates a custom category. Leave it out to let RecipeSage pick a category.',
  );

export const registerShoppingListTools = (context: McpToolContext) => {
  const { server, trpc, userId, language, scopes } = context;

  if (scopes.includes("shoppingLists:read")) {
    server.registerTool(
      "list_shopping_lists",
      {
        title: "List shopping lists",
        description:
          "Lists the shopping lists the user owns or collaborates on.",
        inputSchema: z.object({}),
        annotations: {
          readOnlyHint: true,
          openWorldHint: false,
        },
      },
      async () =>
        runMcpTool(async () => {
          const shoppingLists = await trpc.shoppingLists.getShoppingLists();

          return {
            shoppingLists: shoppingLists.map((shoppingList) => ({
              id: shoppingList.id,
              title: shoppingList.title,
              itemCount: shoppingList._count.items,
              isOwner: shoppingList.userId === userId,
              ownerName: shoppingList.user.name,
              collaborators: shoppingList.collaboratorUsers.map(
                (collaborator) => ({
                  id: collaborator.user.id,
                  name: collaborator.user.name,
                }),
              ),
              appUrl: getAppUrl(`/shopping-lists/${shoppingList.id}`),
            })),
          };
        }),
    );

    server.registerTool(
      "get_shopping_list_items",
      {
        title: "Get shopping list items",
        description:
          "Reads all items on a shopping list, including whether each item is checked off and the category it is filed under. categoryTitle is the stored category, to pass back unchanged. categoryDisplayTitle is the category name to show the user.",
        inputSchema: z.object({
          shoppingListId: shoppingListIdSchema,
        }),
        annotations: {
          readOnlyHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const items = await trpc.shoppingLists.getShoppingListItems({
            shoppingListId: args.shoppingListId,
          });

          return {
            items: await Promise.all(
              items.map(async (item) => {
                const categoryI18nKey = getShoppingListCategoryI18nKey(
                  item.categoryTitle,
                );

                return {
                  id: item.id,
                  title: item.title,
                  completed: item.completed,
                  categoryTitle: item.categoryTitle,
                  categoryDisplayTitle: categoryI18nKey
                    ? await translate(language, categoryI18nKey)
                    : item.categoryTitle,
                  recipe: item.recipe
                    ? {
                        id: item.recipe.id,
                        title: item.recipe.title,
                      }
                    : null,
                };
              }),
            ),
          };
        }),
    );
  }

  if (scopes.includes("shoppingLists:write")) {
    server.registerTool(
      "create_shopping_list",
      {
        title: "Create shopping list",
        description: "Creates a new, empty shopping list.",
        inputSchema: z.object({
          title: shoppingListTitleSchema,
        }),
        annotations: {
          destructiveHint: false,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const result = await trpc.shoppingLists.createShoppingList({
            title: args.title,
            collaboratorUserIds: [],
          });

          return {
            shoppingListId: result.id,
            appUrl: getAppUrl(`/shopping-lists/${result.id}`),
          };
        }),
    );

    server.registerTool(
      "rename_shopping_list",
      {
        title: "Rename shopping list",
        description: "Renames a shopping list.",
        inputSchema: z.object({
          id: shoppingListIdSchema,
          title: shoppingListTitleSchema,
        }),
        annotations: {
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.shoppingLists.updateShoppingList({
            id: args.id,
            title: args.title,
          });

          return {
            renamedShoppingListId: args.id,
          };
        }),
    );

    server.registerTool(
      "delete_shopping_list",
      {
        title: "Delete shopping list",
        description:
          "Permanently deletes a shopping list and all of its items. This cannot be undone. Confirm with the user before you call this.",
        inputSchema: z.object({
          id: shoppingListIdSchema,
        }),
        annotations: {
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.shoppingLists.deleteShoppingList({
            id: args.id,
          });

          return {
            deletedShoppingListId: args.id,
          };
        }),
    );

    server.registerTool(
      "add_shopping_list_items",
      {
        title: "Add items to shopping list",
        description:
          'Adds items to a shopping list. Write each item the way a person would, including the amount, e.g. "2 cups flour". To shop for a recipe, read it with get_recipe and add its ingredients with that recipeId.',
        inputSchema: z.object({
          shoppingListId: shoppingListIdSchema,
          items: z
            .array(
              z.object({
                title: shoppingListItemTitleSchema,
                recipeId: z
                  .uuid()
                  .optional()
                  .describe("The recipe this item is for"),
                categoryTitle: categoryTitleSchema.optional(),
              }),
            )
            .min(1)
            .max(CREATE_SHOPPING_LIST_ITEMS_PAGINATION_LIMIT),
        }),
        annotations: {
          destructiveHint: false,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.shoppingLists.createShoppingListItems({
            shoppingListId: args.shoppingListId,
            items: args.items.map((item) => ({
              title: item.title,
              recipeId: item.recipeId ?? null,
              categoryTitle: item.categoryTitle,
            })),
          });

          return {
            addedItemCount: args.items.length,
          };
        }),
    );

    server.registerTool(
      "update_shopping_list_items",
      {
        title: "Update shopping list items",
        description:
          "Changes items on a shopping list, for example to check items off, rename them or move them to another category. Only the fields you pass are changed.",
        inputSchema: z.object({
          shoppingListId: shoppingListIdSchema,
          items: z
            .array(
              z.object({
                id: z.uuid().describe("The shopping list item ID"),
                title: shoppingListItemTitleSchema.optional(),
                completed: z
                  .boolean()
                  .optional()
                  .describe("True to check the item off"),
                categoryTitle: categoryTitleSchema.optional(),
              }),
            )
            .min(1)
            .max(UPDATE_SHOPPING_LIST_ITEMS_PAGINATION_LIMIT),
        }),
        annotations: {
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.shoppingLists.updateShoppingListItems({
            shoppingListId: args.shoppingListId,
            items: args.items,
          });

          return {
            updatedItemIds: args.items.map((item) => item.id),
          };
        }),
    );

    server.registerTool(
      "delete_shopping_list_items",
      {
        title: "Remove items from shopping list",
        description:
          "Removes items from a shopping list. To mark items as bought, use update_shopping_list_items with completed set to true instead.",
        inputSchema: z.object({
          shoppingListId: shoppingListIdSchema,
          ids: z
            .array(z.uuid())
            .min(1)
            .max(DELETE_SHOPPING_LIST_ITEMS_PAGINATION_LIMIT)
            .describe("The shopping list item IDs"),
        }),
        annotations: {
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.shoppingLists.deleteShoppingListItems({
            shoppingListId: args.shoppingListId,
            ids: args.ids,
          });

          return {
            deletedItemIds: args.ids,
          };
        }),
    );
  }
};
