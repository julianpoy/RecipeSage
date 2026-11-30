import { z } from "zod";
import {
  PROFILE_ITEM_TYPES,
  PROFILE_ITEM_VISIBILITIES,
  type UserPublic,
} from "@recipesage/prisma";
import type { McpToolContext } from "../McpToolContext";
import { McpToolError } from "../McpToolError";
import { runMcpTool } from "../runMcpTool";

const MAX_COLLABORATORS = 100;
const MAX_PROFILE_ITEMS = 50;
const MESSAGE_BODY_LENGTH_LIMIT = 10000;

const userIdSchema = z
  .uuid()
  .describe("A user ID from find_person or list_friends");

const collaboratorUserIdsSchema = z
  .array(userIdSchema)
  .max(MAX_COLLABORATORS)
  .describe(
    "Every user who should collaborate. This replaces the current collaborators, so include the ones to keep. Pass an empty list to stop sharing.",
  );

const formatPerson = (user: Pick<UserPublic, "id" | "name" | "handle">) => ({
  id: user.id,
  name: user.name,
  handle: user.handle,
});

export const registerSharingTools = (context: McpToolContext) => {
  const { server, trpc, userId, scopes } = context;

  if (!scopes.includes("sharing")) return;

  server.registerTool(
    "list_friends",
    {
      title: "List friends",
      description:
        "Lists the user's friends, the friend requests other people sent to the user, and the friend requests the user sent.",
      inputSchema: z.object({}),
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async () =>
      runMcpTool(async () => {
        const friends = await trpc.users.getMyFriends();

        return {
          friends: friends.friends.map(formatPerson),
          incomingRequests: friends.incomingRequests.map(formatPerson),
          outgoingRequests: friends.outgoingRequests.map(formatPerson),
        };
      }),
  );

  server.registerTool(
    "find_person",
    {
      title: "Find person",
      description:
        "Finds another RecipeSage user by their email address or their profile handle. Pass exactly one of the two.",
      inputSchema: z.object({
        email: z.email().optional(),
        handle: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe('The profile handle, without the "@"'),
      }),
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async (args) =>
      runMcpTool(async () => {
        const { email, handle } = args;

        if (email && !handle) {
          const person = await trpc.users.getUserProfileByEmail({ email });
          return { person: formatPerson(person) };
        }

        if (handle && !email) {
          const person = await trpc.users.getUserProfileByHandle({ handle });
          return { person: formatPerson(person) };
        }

        throw new McpToolError("Pass either an email or a handle");
      }),
  );

  server.registerTool(
    "add_friend",
    {
      title: "Add friend",
      description:
        "Sends a friend request to another user. If that user already sent the user a friend request, this accepts it.",
      inputSchema: z.object({
        friendId: userIdSchema,
      }),
      annotations: {
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) =>
      runMcpTool(async () => {
        await trpc.users.createFriendship({
          friendId: args.friendId,
        });

        return {
          friendId: args.friendId,
        };
      }),
  );

  server.registerTool(
    "remove_friend",
    {
      title: "Remove friend",
      description:
        "Removes a friend. This also declines a friend request from that user, or cancels a friend request the user sent. Confirm with the user before you call this.",
      inputSchema: z.object({
        friendId: userIdSchema,
      }),
      annotations: {
        destructiveHint: true,
        openWorldHint: false,
      },
    },
    async (args) =>
      runMcpTool(async () => {
        await trpc.users.deleteFriendship({
          friendId: args.friendId,
        });

        return {
          removedFriendId: args.friendId,
        };
      }),
  );

  server.registerTool(
    "get_my_profile",
    {
      title: "Get my profile",
      description:
        "Reads the user's public profile settings: name, handle, whether the profile is turned on, and the items shown on it.",
      inputSchema: z.object({}),
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async () =>
      runMcpTool(async () => {
        const [me, profileItems] = await Promise.all([
          trpc.users.getMe(),
          trpc.users.getVisibleUserProfileItems({ userId }),
        ]);

        return {
          name: me.name,
          handle: me.handle,
          enableProfile: me.enableProfile,
          profileItems: profileItems.map((profileItem) => ({
            title: profileItem.title,
            type: profileItem.type,
            visibility: profileItem.visibility,
            recipeId: profileItem.recipe?.id ?? null,
            labelId: profileItem.label?.id ?? null,
          })),
        };
      }),
  );

  server.registerTool(
    "update_my_profile",
    {
      title: "Update my profile",
      description:
        'Changes the user\'s public profile settings. Only the fields you pass are changed. Passing profileItems replaces all items on the profile. An item of type "all-recipes" shows all of the user\'s recipes, "label" shows the recipes with one label, and "recipe" shows one recipe. Profile photos can only be changed in the RecipeSage app.',
      inputSchema: z.object({
        name: z.string().trim().min(1).max(254).optional(),
        handle: z
          .string()
          .trim()
          .min(1)
          .max(255)
          .optional()
          .describe(
            "The profile handle. It can contain only letters, numbers, underscores and dots.",
          ),
        enableProfile: z
          .boolean()
          .optional()
          .describe("True to turn the public profile on"),
        profileItems: z
          .array(
            z.object({
              title: z.string().trim().min(1).max(254),
              type: z.enum(PROFILE_ITEM_TYPES),
              visibility: z
                .enum(PROFILE_ITEM_VISIBILITIES)
                .describe(
                  '"public" shows the item to everyone, "friends-only" only to friends',
                ),
              recipeId: z
                .uuid()
                .optional()
                .describe('The recipe to show, for type "recipe"'),
              labelId: z
                .uuid()
                .optional()
                .describe('The label to show, for type "label"'),
            }),
          )
          .max(MAX_PROFILE_ITEMS)
          .optional(),
      }),
      annotations: {
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) =>
      runMcpTool(async () => {
        await trpc.users.updateMyProfile({
          name: args.name,
          handle: args.handle,
          enableProfile: args.enableProfile,
          profileItems: args.profileItems,
        });

        return {
          updated: true,
        };
      }),
  );

  if (scopes.includes("recipes:read")) {
    server.registerTool(
      "send_recipe",
      {
        title: "Send recipe",
        description:
          "Sends a copy of a recipe to another user. The copy goes to the inbox folder of that user, with an optional message.",
        inputSchema: z.object({
          recipeId: z.uuid().describe("The recipe to send"),
          toUserId: userIdSchema,
          message: z.string().max(MESSAGE_BODY_LENGTH_LIMIT).optional(),
        }),
        annotations: {
          destructiveHint: false,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.messages.createMessage({
            to: args.toUserId,
            recipeId: args.recipeId,
            body: args.message,
          });

          return {
            sentRecipeId: args.recipeId,
            toUserId: args.toUserId,
          };
        }),
    );
  }

  if (scopes.includes("mealPlans:write")) {
    server.registerTool(
      "set_meal_plan_collaborators",
      {
        title: "Set meal plan collaborators",
        description:
          "Shares a meal plan the user owns with other users, or stops sharing it. Collaborators can see and change the meal plan.",
        inputSchema: z.object({
          mealPlanId: z.uuid().describe("The meal plan ID"),
          collaboratorUserIds: collaboratorUserIdsSchema,
        }),
        annotations: {
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.mealPlans.updateMealPlan({
            id: args.mealPlanId,
            collaboratorUserIds: args.collaboratorUserIds,
          });

          return {
            mealPlanId: args.mealPlanId,
            collaboratorUserIds: args.collaboratorUserIds,
          };
        }),
    );

    server.registerTool(
      "leave_meal_plan",
      {
        title: "Leave meal plan",
        description:
          "Removes the user from a meal plan that another user shared with them. The user can no longer see the meal plan. Confirm with the user before you call this.",
        inputSchema: z.object({
          mealPlanId: z.uuid().describe("The meal plan ID"),
        }),
        annotations: {
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.mealPlans.detachMealPlan({
            id: args.mealPlanId,
          });

          return {
            leftMealPlanId: args.mealPlanId,
          };
        }),
    );
  }

  if (scopes.includes("shoppingLists:write")) {
    server.registerTool(
      "set_shopping_list_collaborators",
      {
        title: "Set shopping list collaborators",
        description:
          "Shares a shopping list the user owns with other users, or stops sharing it. Collaborators can see and change the shopping list.",
        inputSchema: z.object({
          shoppingListId: z.uuid().describe("The shopping list ID"),
          collaboratorUserIds: collaboratorUserIdsSchema,
        }),
        annotations: {
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.shoppingLists.updateShoppingList({
            id: args.shoppingListId,
            collaboratorUserIds: args.collaboratorUserIds,
          });

          return {
            shoppingListId: args.shoppingListId,
            collaboratorUserIds: args.collaboratorUserIds,
          };
        }),
    );

    server.registerTool(
      "leave_shopping_list",
      {
        title: "Leave shopping list",
        description:
          "Removes the user from a shopping list that another user shared with them. The user can no longer see the shopping list. Confirm with the user before you call this.",
        inputSchema: z.object({
          shoppingListId: z.uuid().describe("The shopping list ID"),
        }),
        annotations: {
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.shoppingLists.detachShoppingList({
            id: args.shoppingListId,
          });

          return {
            leftShoppingListId: args.shoppingListId,
          };
        }),
    );
  }
};
