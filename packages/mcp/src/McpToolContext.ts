import type { McpServer } from "@modelcontextprotocol/server";
import type { createAppRouterCaller } from "@recipesage/trpc";
import type { OAuthScope } from "@recipesage/util/shared";

export interface McpToolContext {
  server: McpServer;
  trpc: ReturnType<typeof createAppRouterCaller>;
  userId: string;
  language: string;
  scopes: OAuthScope[];
}
