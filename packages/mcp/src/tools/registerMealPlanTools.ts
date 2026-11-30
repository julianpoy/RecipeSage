import { z } from "zod";
import type { MealPlanItemSummary } from "@recipesage/prisma";
import {
  CREATE_MEAL_PLAN_ITEMS_PAGINATION_LIMIT,
  DELETE_MEAL_PLAN_ITEMS_PAGINATION_LIMIT,
  getOrderedMeals,
  MEAL_PLAN_CUSTOM_MEAL_OPTIONS_LENGTH_LIMIT,
  MEAL_PLAN_ITEMS_MEAL_LENGTH_LIMIT,
  MEAL_PLAN_ITEMS_NOTES_LENGTH_LIMIT,
  MEAL_PLAN_ITEMS_TITLE_LENGTH_LIMIT,
  MEAL_PLAN_TITLE_LENGTH_LIMIT,
  parseCustomMealOptions,
  UPDATE_MEAL_PLAN_ITEMS_PAGINATION_LIMIT,
} from "@recipesage/util/shared";
import { getAppUrl } from "@recipesage/util/server/general";
import type { McpToolContext } from "../McpToolContext";
import { McpToolError } from "../McpToolError";
import { runMcpTool } from "../runMcpTool";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe("A date as YYYY-MM-DD");

const mealSchema = z
  .string()
  .trim()
  .min(1)
  .max(MEAL_PLAN_ITEMS_MEAL_LENGTH_LIMIT)
  .describe(
    "The meal slot. Use one of the meals listed for the meal plan by list_meal_plans, such as breakfast, lunch, dinner, snacks or other.",
  );

const mealPlanIdSchema = z.uuid().describe("The meal plan ID");
const mealPlanTitleSchema = z
  .string()
  .trim()
  .min(1)
  .max(MEAL_PLAN_TITLE_LENGTH_LIMIT);
const mealPlanItemTitleSchema = z
  .string()
  .trim()
  .min(1)
  .max(MEAL_PLAN_ITEMS_TITLE_LENGTH_LIMIT);
const mealPlanItemNotesSchema = z
  .string()
  .max(MEAL_PLAN_ITEMS_NOTES_LENGTH_LIMIT);

const formatMealPlanItem = (item: MealPlanItemSummary) => ({
  id: item.id,
  title: item.title,
  scheduledDate: item.scheduledDate,
  meal: item.meal,
  notes: item.notes,
  recipe: item.recipe
    ? {
        id: item.recipe.id,
        title: item.recipe.title,
      }
    : null,
});

const buildCustomMealOptions = (
  meals: string[],
  existingCustomMealOptions: string | null,
) => {
  const colorsByMealName = new Map(
    parseCustomMealOptions(existingCustomMealOptions).map((entry) => [
      entry.name.toLowerCase(),
      entry.color,
    ]),
  );

  const customMealOptions = meals
    .map((meal) => {
      const color = colorsByMealName.get(meal.toLowerCase());
      return color ? `${color} ${meal}` : meal;
    })
    .join("\n");

  if (customMealOptions.length > MEAL_PLAN_CUSTOM_MEAL_OPTIONS_LENGTH_LIMIT) {
    throw new McpToolError("The list of meals is too long");
  }

  return customMealOptions || null;
};

export const registerMealPlanTools = (context: McpToolContext) => {
  const { server, trpc, userId, scopes } = context;

  if (scopes.includes("mealPlans:read")) {
    server.registerTool(
      "list_meal_plans",
      {
        title: "List meal plans",
        description:
          "Lists the meal plans the user owns or collaborates on, with the meal slots each plan uses.",
        inputSchema: z.object({}),
        annotations: {
          readOnlyHint: true,
          openWorldHint: false,
        },
      },
      async () =>
        runMcpTool(async () => {
          const mealPlans = await trpc.mealPlans.getMealPlans();

          return {
            mealPlans: mealPlans.map((mealPlan) => ({
              id: mealPlan.id,
              title: mealPlan.title,
              meals: getOrderedMeals(mealPlan.customMealOptions),
              itemCount: mealPlan._count.items,
              isOwner: mealPlan.userId === userId,
              ownerName: mealPlan.user.name,
              collaborators: mealPlan.collaboratorUsers.map((collaborator) => ({
                id: collaborator.user.id,
                name: collaborator.user.name,
              })),
              appUrl: getAppUrl(`/meal-planners/${mealPlan.id}`),
            })),
          };
        }),
    );

    server.registerTool(
      "get_meal_plan_items",
      {
        title: "Get meal plan items",
        description:
          "Reads the meals scheduled in a meal plan between two dates, inclusive.",
        inputSchema: z.object({
          mealPlanId: mealPlanIdSchema,
          startDate: dateSchema,
          endDate: dateSchema,
        }),
        annotations: {
          readOnlyHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const items = await trpc.mealPlans.getMealPlanItemsByDateRange({
            mealPlanId: args.mealPlanId,
            startDate: args.startDate,
            endDate: args.endDate,
          });

          return {
            items: items.map(formatMealPlanItem),
          };
        }),
    );
  }

  if (scopes.includes("mealPlans:write")) {
    server.registerTool(
      "create_meal_plan",
      {
        title: "Create meal plan",
        description: "Creates a new, empty meal plan.",
        inputSchema: z.object({
          title: mealPlanTitleSchema,
        }),
        annotations: {
          destructiveHint: false,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const result = await trpc.mealPlans.createMealPlan({
            title: args.title,
            collaboratorUserIds: [],
          });

          return {
            mealPlanId: result.id,
            appUrl: getAppUrl(`/meal-planners/${result.id}`),
          };
        }),
    );

    server.registerTool(
      "update_meal_plan",
      {
        title: "Update meal plan",
        description:
          "Renames a meal plan or changes its meal slots. Only the fields you pass are changed.",
        inputSchema: z.object({
          id: mealPlanIdSchema,
          title: mealPlanTitleSchema.optional(),
          meals: z
            .array(
              z.string().trim().min(1).max(MEAL_PLAN_ITEMS_MEAL_LENGTH_LIMIT),
            )
            .max(50)
            .optional()
            .describe(
              "The meal slots to show, in order, such as breakfast, brunch and dinner. Default meals (breakfast, lunch, dinner, snacks and other) that are not in the list are added after it, so they cannot be removed. Pass an empty list to go back to the default meals in their default order.",
            ),
        }),
        annotations: {
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          if (args.title === undefined && args.meals === undefined) {
            throw new McpToolError("Pass a title, meals, or both");
          }

          let customMealOptions: string | null | undefined;
          if (args.meals) {
            const existing = await trpc.mealPlans.getMealPlan({
              id: args.id,
            });
            customMealOptions = buildCustomMealOptions(
              args.meals,
              existing.customMealOptions,
            );
          }

          await trpc.mealPlans.updateMealPlan({
            id: args.id,
            title: args.title,
            customMealOptions,
          });

          return {
            updatedMealPlanId: args.id,
          };
        }),
    );

    server.registerTool(
      "delete_meal_plan",
      {
        title: "Delete meal plan",
        description:
          "Permanently deletes a meal plan and all of its scheduled meals. This cannot be undone. Confirm with the user before you call this.",
        inputSchema: z.object({
          id: mealPlanIdSchema,
        }),
        annotations: {
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.mealPlans.deleteMealPlan({
            id: args.id,
          });

          return {
            deletedMealPlanId: args.id,
          };
        }),
    );

    server.registerTool(
      "add_meal_plan_items",
      {
        title: "Add meals to meal plan",
        description:
          "Schedules one or more meals in a meal plan. Link a meal to a recipe with recipeId, or leave recipeId out for a meal without a recipe.",
        inputSchema: z.object({
          mealPlanId: mealPlanIdSchema,
          items: z
            .array(
              z.object({
                title: mealPlanItemTitleSchema,
                scheduledDate: dateSchema,
                meal: mealSchema,
                recipeId: z
                  .uuid()
                  .optional()
                  .describe("The recipe to link to this meal"),
                notes: mealPlanItemNotesSchema.optional(),
              }),
            )
            .min(1)
            .max(CREATE_MEAL_PLAN_ITEMS_PAGINATION_LIMIT),
        }),
        annotations: {
          destructiveHint: false,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.mealPlans.createMealPlanItems({
            mealPlanId: args.mealPlanId,
            items: args.items.map((item) => ({
              title: item.title,
              scheduledDate: item.scheduledDate,
              meal: item.meal,
              recipeId: item.recipeId ?? null,
              notes: item.notes,
            })),
          });

          return {
            addedItemCount: args.items.length,
          };
        }),
    );

    server.registerTool(
      "update_meal_plan_items",
      {
        title: "Update meal plan items",
        description:
          "Changes scheduled meals, for example to move them to another date or meal slot. Read the items with get_meal_plan_items first, and pass the full new values for each item. Pass recipeId as null for a meal without a recipe.",
        inputSchema: z.object({
          mealPlanId: mealPlanIdSchema,
          items: z
            .array(
              z.object({
                id: z.uuid().describe("The meal plan item ID"),
                title: mealPlanItemTitleSchema,
                scheduledDate: dateSchema,
                meal: mealSchema,
                recipeId: z.uuid().nullable(),
                notes: mealPlanItemNotesSchema
                  .optional()
                  .describe("Leave this out to keep the current notes"),
              }),
            )
            .min(1)
            .max(UPDATE_MEAL_PLAN_ITEMS_PAGINATION_LIMIT),
        }),
        annotations: {
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.mealPlans.updateMealPlanItems({
            mealPlanId: args.mealPlanId,
            items: args.items,
          });

          return {
            updatedItemIds: args.items.map((item) => item.id),
          };
        }),
    );

    server.registerTool(
      "delete_meal_plan_items",
      {
        title: "Remove meals from meal plan",
        description:
          "Removes one or more scheduled meals from a meal plan. Confirm with the user before you call this.",
        inputSchema: z.object({
          mealPlanId: mealPlanIdSchema,
          ids: z
            .array(z.uuid())
            .min(1)
            .max(DELETE_MEAL_PLAN_ITEMS_PAGINATION_LIMIT)
            .describe("The meal plan item IDs"),
        }),
        annotations: {
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.mealPlans.deleteMealPlanItems({
            mealPlanId: args.mealPlanId,
            ids: args.ids,
          });

          return {
            deletedItemIds: args.ids,
          };
        }),
    );
  }
};
