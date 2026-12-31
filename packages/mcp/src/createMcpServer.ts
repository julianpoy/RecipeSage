import {
  McpServer,
  type McpRequestContext,
} from "@modelcontextprotocol/server";
import { createAppRouterCaller } from "@recipesage/trpc";
import { config } from "@recipesage/util/server/general";
import { isOAuthScope } from "@recipesage/util/shared";
import { getMcpRateLimitKey } from "./getMcpRateLimitKey";
import { mcpAuthExtraSchema } from "./mcpAuthExtraSchema";
import { registerRecipeTools } from "./tools/registerRecipeTools";
import { registerLabelTools } from "./tools/registerLabelTools";
import { registerMealPlanTools } from "./tools/registerMealPlanTools";
import { registerShoppingListTools } from "./tools/registerShoppingListTools";
import { registerSharingTools } from "./tools/registerSharingTools";

const MCP_SERVER_INSTRUCTIONS = [
  "RecipeSage is the user's personal recipe manager. These tools read and change the user's own recipes, labels, label groups, meal plans and shopping lists, and share them with other people. They also read recipes that friends share with the user, and change them if the friend allows it.",
  "Recipe ingredients and instructions are plain text with one entry per line. A line wrapped in square brackets is a section header.",
  "Search or list recipes first to find IDs, then use get_recipe to read a full recipe.",
  "Ask the user before you delete anything.",
  "Before you share anything with another person, add a friend, or change the public profile, confirm the person and the change with the user.",
  "Write recipe content in the language the user uses with you.",
  "If the user asks how to do something in the RecipeSage app, or asks about a feature these tools do not cover, use the RecipeSage documentation at https://docs.recipesage.com to help them.",
].join("\n");

export const createMcpServer = ({ authInfo }: McpRequestContext) => {
  if (!authInfo) {
    throw new Error("MCP requests must be authenticated");
  }

  const { userId, ip, language } = mcpAuthExtraSchema.parse(authInfo.extra);

  const server = new McpServer(
    {
      name: "recipesage",
      title: "RecipeSage",
      version: process.env.VERSION ?? "development",
      websiteUrl: config.appUi.baseUrl,
    },
    {
      instructions: MCP_SERVER_INSTRUCTIONS,
    },
  );

  const context = {
    server,
    trpc: createAppRouterCaller({
      session: {
        userId,
        token: authInfo.token,
      },
      language,
      ip,
      appVersion: process.env.VERSION || "development",
      rateLimitKey: getMcpRateLimitKey(userId),
    }),
    userId,
    language,
    scopes: authInfo.scopes.filter(isOAuthScope),
  };

  registerRecipeTools(context);
  registerLabelTools(context);
  registerMealPlanTools(context);
  registerShoppingListTools(context);
  registerSharingTools(context);

  return server;
};
