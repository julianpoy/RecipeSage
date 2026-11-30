import { cleanLabelTitle } from "@recipesage/util/shared";
import type { McpToolContext } from "../McpToolContext";

export const getOrCreateLabelIdsByTitle = async (
  trpc: McpToolContext["trpc"],
  labelTitles: string[],
) => {
  const titles = [
    ...new Set(
      labelTitles.map(cleanLabelTitle).filter((title) => title.length),
    ),
  ];
  if (!titles.length) return [];

  const existingLabels = await trpc.labels.getLabels();
  const existingLabelIdByTitle = new Map(
    existingLabels.map((label) => [label.title, label.id]),
  );

  const labelIds: string[] = [];
  for (const title of titles) {
    const existingLabelId = existingLabelIdByTitle.get(title);
    if (existingLabelId) {
      labelIds.push(existingLabelId);
      continue;
    }

    const label = await trpc.labels.createLabel({
      title,
      labelGroupId: null,
    });
    labelIds.push(label.id);
  }

  return labelIds;
};
