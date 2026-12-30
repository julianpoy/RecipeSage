import { z } from "zod";
import {
  PROFILE_ITEM_TYPES,
  RecipeShareAccessLevel,
  RecipeShareType,
  type RecipeShareSummary,
  type UserPublic,
} from "@recipesage/prisma";
import type { McpToolContext } from "../McpToolContext";
import { McpToolError } from "../McpToolError";
import { runMcpTool } from "../runMcpTool";

const MAX_COLLABORATORS = 100;
const MAX_PROFILE_ITEMS = 50;
const MAX_SHARE_RECIPIENTS = 20;
const MAX_SHARE_TARGETS = 100;
const MAX_SHARES_TO_END = 1000;
const MESSAGE_BODY_LENGTH_LIMIT = 10000;

const userIdSchema = z
  .uuid()
  .describe("A user ID from find_person or list_friends");

const collaboratorUserIdsSchema = z
  .array(z.uuid().describe("A user ID from list_friends"))
  .max(MAX_COLLABORATORS)
  .describe(
    "Every user who should collaborate. This replaces the current collaborators, so include the ones to keep. Pass an empty list to stop sharing.",
  );

const formatPerson = (user: Pick<UserPublic, "id" | "name" | "handle">) => ({
  id: user.id,
  name: user.name,
  handle: user.handle,
});

const formatRecipeShare = (recipeShare: RecipeShareSummary) => ({
  id: recipeShare.id,
  type: recipeShare.type,
  label: recipeShare.label,
  recipe: recipeShare.recipe
    ? {
        id: recipeShare.recipe.id,
        title: recipeShare.recipe.title,
      }
    : null,
  accessLevel: recipeShare.accessLevel,
  isFriendRequestAccepted: recipeShare.isFriendRequestAccepted,
});

export const registerSharingTools = (context: McpToolContext) => {
  const { server, trpc, userId, scopes } = context;

  if (!scopes.includes("sharing")) return;

  const assertNewCollaboratorsAreFriends = async (
    currentCollaborators: { user: Pick<UserPublic, "id"> }[],
    collaboratorUserIds: string[],
  ) => {
    const { friends } = await trpc.users.getMyFriends();
    const allowedUserIds = new Set([
      ...currentCollaborators.map(({ user }) => user.id),
      ...friends.map((friend) => friend.id),
    ]);
    if (collaboratorUserIds.some((id) => !allowedUserIds.has(id))) {
      throw new McpToolError(
        "You can only add friends who accepted the friend request. Use list_friends to see them.",
      );
    }
  };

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
        await trpc.users.createFriendshipV2({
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
        "Removes a friend. This also declines a friend request from that user, or cancels a friend request the user sent. Recipes that the two share with each other are no longer shared. Confirm with the user before you call this.",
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
          trpc.users.getPublicUserProfileItems({ userId }),
        ]);

        return {
          name: me.name,
          handle: me.handle,
          enableProfile: me.enableProfile,
          profileItems: profileItems.map((profileItem) => ({
            title: profileItem.title,
            type: profileItem.type,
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
        'Changes the user\'s public profile settings. Everything on the profile is visible to everyone, also to people without an account. To share recipes only with friends, use share_recipes instead. Only the fields you pass are changed. Passing profileItems replaces all items on the profile. An item of type "all-recipes" shows all of the user\'s recipes, "label" shows the recipes with one label, and "recipe" shows one recipe. Profile photos can only be changed in the RecipeSage app.',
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
                .literal("public")
                .optional()
                .describe(
                  'Always "public". An item that only some people can see is not possible.',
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
        await trpc.users.updateMyProfileV2({
          name: args.name,
          handle: args.handle,
          enableProfile: args.enableProfile,
          profileItems: args.profileItems?.map(
            ({ title, type, recipeId, labelId }) => ({
              title,
              type,
              recipeId,
              labelId,
            }),
          ),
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

  if (scopes.includes("recipes:read")) {
    server.registerTool(
      "get_recipe_shares",
      {
        title: "Get recipe shares",
        description:
          "Reads which recipes the user shares with one friend, and which recipes that friend shares with the user. Each share covers all recipes, the recipes with one label, or one recipe. While isFriendRequestAccepted is false, the friend can't see the shared recipes yet.",
        inputSchema: z.object({
          friendId: userIdSchema,
        }),
        annotations: {
          readOnlyHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const { sharedByMe, sharedWithMe } =
            await trpc.recipeShares.getRecipeShares({
              userId: args.friendId,
            });

          return {
            sharedByUser: sharedByMe.map(formatRecipeShare),
            sharedByFriend: sharedWithMe.map(formatRecipeShare),
          };
        }),
    );
  }

  if (scopes.includes("recipes:write")) {
    server.registerTool(
      "share_recipes",
      {
        title: "Share recipes",
        description:
          "Shares recipes with friends, or changes whether friends can edit recipes that are already shared. Friends see the user's recipes themselves and every later change to them. To send a copy, use send_recipe instead. A person who did not accept the user's friend request yet gets access when they accept it.",
        inputSchema: z.object({
          friendIds: z.array(userIdSchema).min(1).max(MAX_SHARE_RECIPIENTS),
          allRecipes: z
            .boolean()
            .optional()
            .describe(
              "True to share all of the user's recipes, also the ones added later",
            ),
          labelIds: z
            .array(z.uuid())
            .max(MAX_SHARE_TARGETS)
            .optional()
            .describe(
              "Labels whose recipes to share, also the recipes that get the label later",
            ),
          recipeIds: z
            .array(z.uuid())
            .max(MAX_SHARE_TARGETS)
            .optional()
            .describe("Single recipes to share"),
          accessLevel: z
            .enum(RecipeShareAccessLevel)
            .describe(
              "VIEWER lets the friends view the recipes. EDITOR also lets them change the recipes.",
            ),
        }),
        annotations: {
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const targets = [
            ...(args.allRecipes ? [{ type: RecipeShareType.ALL_RECIPES }] : []),
            ...(args.labelIds ?? []).map((labelId) => ({
              type: RecipeShareType.LABEL,
              labelId,
            })),
            ...(args.recipeIds ?? []).map((recipeId) => ({
              type: RecipeShareType.RECIPE,
              recipeId,
            })),
          ];
          if (!targets.length) {
            throw new McpToolError(
              "Pass allRecipes, or at least one label or recipe ID",
            );
          }

          const { friendIds, accessLevel } = args;
          await trpc.recipeShares.upsertRecipeShares({
            shares: friendIds.flatMap((recipientUserId) =>
              targets.map((target) => ({
                recipientUserId,
                target,
                accessLevel,
              })),
            ),
          });

          return { friendIds, accessLevel };
        }),
    );

    server.registerTool(
      "stop_sharing_recipes",
      {
        title: "Stop sharing recipes",
        description:
          "Ends shares from get_recipe_shares. This works for recipes the user shares with a friend, and for recipes a friend shares with the user. The recipes are then no longer listed for the friend, or for the user, unless they are also shared in another way. Their own labels, ratings and last made dates come back if the recipes are shared again. Confirm with the user before you call this.",
        inputSchema: z.object({
          shareIds: z
            .array(z.uuid())
            .min(1)
            .max(MAX_SHARES_TO_END)
            .describe("The IDs of the shares to end, from get_recipe_shares"),
        }),
        annotations: {
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.recipeShares.deleteRecipeShares({
            ids: args.shareIds,
          });

          return {
            endedShareIds: args.shareIds,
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
          "Shares a meal plan the user owns with friends, or stops sharing it. Collaborators can see and change the meal plan. A friend must accept the friend request before you can add them.",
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
          const { collaboratorUsers } = await trpc.mealPlans.getMealPlan({
            id: args.mealPlanId,
          });
          await assertNewCollaboratorsAreFriends(
            collaboratorUsers,
            args.collaboratorUserIds,
          );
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
          "Shares a shopping list the user owns with friends, or stops sharing it. Collaborators can see and change the shopping list. A friend must accept the friend request before you can add them.",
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
          const { collaboratorUsers } =
            await trpc.shoppingLists.getShoppingList({
              id: args.shoppingListId,
            });
          await assertNewCollaboratorsAreFriends(
            collaboratorUsers,
            args.collaboratorUserIds,
          );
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
