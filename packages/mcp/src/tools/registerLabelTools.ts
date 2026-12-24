import { z } from "zod";
import type { McpToolContext } from "../McpToolContext";
import { McpToolError } from "../McpToolError";
import { runMcpTool } from "../runMcpTool";

const labelIdSchema = z.uuid().describe("The label ID from list_labels");
const labelGroupIdSchema = z
  .uuid()
  .describe("The label group ID from list_label_groups");
const labelTitleSchema = z.string().trim().min(1).max(100);
const labelGroupTitleSchema = z.string().trim().min(1).max(254);
const warnWhenNotPresentSchema = z
  .boolean()
  .describe(
    "When true, RecipeSage reminds the user to pick a label from this group when they save a recipe without one",
  );

export const registerLabelTools = (context: McpToolContext) => {
  const { server, trpc, scopes } = context;

  if (scopes.includes("recipes:read")) {
    server.registerTool(
      "list_labels",
      {
        title: "List labels",
        description:
          "Lists all of the user's recipe labels, with the number of recipes that use each label and the label group it belongs to.",
        inputSchema: z.object({}),
        annotations: {
          readOnlyHint: true,
          openWorldHint: false,
        },
      },
      async () =>
        runMcpTool(async () => {
          const labels = await trpc.labels.getLabels();

          return {
            labels: labels.map((label) => ({
              id: label.id,
              title: label.title,
              recipeCount: label._count.recipeLabels,
              labelGroup: label.labelGroup
                ? {
                    id: label.labelGroup.id,
                    title: label.labelGroup.title,
                  }
                : null,
            })),
          };
        }),
    );

    server.registerTool(
      "list_label_groups",
      {
        title: "List label groups",
        description:
          "Lists the user's label groups. A label group collects related labels, such as a group for courses or for cuisines.",
        inputSchema: z.object({}),
        annotations: {
          readOnlyHint: true,
          openWorldHint: false,
        },
      },
      async () =>
        runMcpTool(async () => {
          const [labelGroups, labels] = await Promise.all([
            trpc.labelGroups.getLabelGroups(),
            trpc.labels.getLabels(),
          ]);

          return {
            labelGroups: labelGroups.map((labelGroup) => ({
              id: labelGroup.id,
              title: labelGroup.title,
              warnWhenNotPresent: labelGroup.warnWhenNotPresent,
              labels: labels
                .filter((label) => label.labelGroupId === labelGroup.id)
                .map((label) => ({
                  id: label.id,
                  title: label.title,
                })),
            })),
          };
        }),
    );
  }

  if (scopes.includes("recipes:write")) {
    server.registerTool(
      "create_label",
      {
        title: "Create label",
        description:
          "Creates a new label, optionally inside a label group. To add a label to recipes, use add_label_to_recipes instead.",
        inputSchema: z.object({
          title: labelTitleSchema,
          labelGroupId: labelGroupIdSchema.optional(),
        }),
        annotations: {
          destructiveHint: false,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const label = await trpc.labels.createLabel({
            title: args.title,
            labelGroupId: args.labelGroupId ?? null,
          });

          return {
            label: {
              id: label.id,
              title: label.title,
            },
          };
        }),
    );

    server.registerTool(
      "add_label_to_recipes",
      {
        title: "Add label to recipes",
        description:
          "Adds a label to one or more of the user's recipes. The label is created if it does not exist yet. If the user shares the label with friends, those friends also get access to the user's own recipes in it.",
        inputSchema: z.object({
          label: labelTitleSchema,
          recipeIds: z.array(z.uuid()).min(1).max(200),
        }),
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const label = await trpc.labels.upsertLabel({
            title: args.label,
            addToRecipeIds: args.recipeIds,
          });

          return {
            label: {
              id: label.id,
              title: label.title,
              recipeCount: label._count.recipeLabels,
            },
          };
        }),
    );

    server.registerTool(
      "update_label",
      {
        title: "Update label",
        description:
          "Renames a label or moves it to another label group. Pass labelGroupId as null to take the label out of its group.",
        inputSchema: z.object({
          id: labelIdSchema,
          title: labelTitleSchema.optional(),
          labelGroupId: labelGroupIdSchema.nullable().optional(),
        }),
        annotations: {
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.labels.updateLabel({
            id: args.id,
            title: args.title,
            labelGroupId: args.labelGroupId,
          });

          return {
            updatedLabelId: args.id,
          };
        }),
    );

    server.registerTool(
      "merge_labels",
      {
        title: "Merge labels",
        description:
          "Moves every recipe from one label to another label, then deletes the first label. Use this to combine duplicate labels. If the first label is shared, that share ends. If the label to keep is shared, those friends also get access to the moved recipes. Confirm with the user before you call this.",
        inputSchema: z.object({
          sourceLabelId: labelIdSchema.describe(
            "The label to merge away. It is deleted after the merge.",
          ),
          targetLabelId: labelIdSchema.describe("The label to keep"),
        }),
        annotations: {
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.labels.mergeLabels({
            sourceId: args.sourceLabelId,
            targetId: args.targetLabelId,
          });

          return {
            mergedIntoLabelId: args.targetLabelId,
          };
        }),
    );

    server.registerTool(
      "delete_label",
      {
        title: "Delete label",
        description:
          "Deletes one of the user's labels. The recipes that had the label are kept. If the label is shared, that share ends, and those friends lose access to its recipes unless they are also shared in another way. Confirm with the user before you call this.",
        inputSchema: z.object({
          id: labelIdSchema,
        }),
        annotations: {
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.labels.deleteLabel({
            id: args.id,
            includeAttachedRecipes: false,
          });

          return {
            deletedLabelId: args.id,
          };
        }),
    );

    server.registerTool(
      "create_label_group",
      {
        title: "Create label group",
        description:
          "Creates a label group and puts the given labels in it. A label can be in only one group, so labels move out of their old group.",
        inputSchema: z.object({
          title: labelGroupTitleSchema,
          labelIds: z.array(labelIdSchema).optional(),
          warnWhenNotPresent: warnWhenNotPresentSchema.optional(),
        }),
        annotations: {
          destructiveHint: false,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const labelGroup = await trpc.labelGroups.createLabelGroup({
            title: args.title,
            labelIds: args.labelIds ?? [],
            warnWhenNotPresent: args.warnWhenNotPresent ?? false,
          });

          return {
            labelGroup: {
              id: labelGroup.id,
              title: labelGroup.title,
              warnWhenNotPresent: labelGroup.warnWhenNotPresent,
            },
          };
        }),
    );

    server.registerTool(
      "update_label_group",
      {
        title: "Update label group",
        description:
          "Changes a label group. Only the fields you pass are changed. Passing labelIds replaces the labels in the group.",
        inputSchema: z.object({
          id: labelGroupIdSchema,
          title: labelGroupTitleSchema.optional(),
          labelIds: z.array(labelIdSchema).optional(),
          warnWhenNotPresent: warnWhenNotPresentSchema.optional(),
        }),
        annotations: {
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          const labelGroups = await trpc.labelGroups.getLabelGroups();
          const existing = labelGroups.find(
            (labelGroup) => labelGroup.id === args.id,
          );
          if (!existing) {
            throw new McpToolError("Label group not found");
          }

          const labelIds =
            args.labelIds ??
            (await trpc.labels.getLabels())
              .filter((label) => label.labelGroupId === existing.id)
              .map((label) => label.id);

          const labelGroup = await trpc.labelGroups.updateLabelGroup({
            id: existing.id,
            title: args.title ?? existing.title,
            labelIds,
            warnWhenNotPresent:
              args.warnWhenNotPresent ?? existing.warnWhenNotPresent,
          });

          return {
            labelGroup: {
              id: labelGroup.id,
              title: labelGroup.title,
              warnWhenNotPresent: labelGroup.warnWhenNotPresent,
            },
          };
        }),
    );

    server.registerTool(
      "delete_label_group",
      {
        title: "Delete label group",
        description:
          "Deletes a label group. The labels in it are kept and are no longer in a group. Confirm with the user before you call this.",
        inputSchema: z.object({
          id: labelGroupIdSchema,
        }),
        annotations: {
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      async (args) =>
        runMcpTool(async () => {
          await trpc.labelGroups.deleteLabelGroup({
            id: args.id,
          });

          return {
            deletedLabelGroupId: args.id,
          };
        }),
    );
  }
};
