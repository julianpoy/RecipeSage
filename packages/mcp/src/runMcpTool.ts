import type { CallToolResult } from "@modelcontextprotocol/server";
import { TRPCError } from "@trpc/server";
import * as Sentry from "@sentry/node";
import { McpToolError } from "./McpToolError";

const UNEXPECTED_ERROR_MESSAGE = "An unexpected error occurred";

const toolErrorResult = (message: string): CallToolResult => ({
  isError: true,
  content: [
    {
      type: "text",
      text: message,
    },
  ],
});

const isExpectedError = (e: unknown) => {
  if (e instanceof TRPCError) return e.code !== "INTERNAL_SERVER_ERROR";
  return e instanceof McpToolError;
};

export const runMcpTool = async (
  handler: () => Promise<Record<string, unknown>>,
): Promise<CallToolResult> => {
  try {
    const result = await handler();

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(result),
        },
      ],
      structuredContent: result,
    };
  } catch (e) {
    if (isExpectedError(e) && e instanceof Error) {
      return toolErrorResult(e.message);
    }

    Sentry.captureException(e);
    return toolErrorResult(UNEXPECTED_ERROR_MESSAGE);
  }
};
