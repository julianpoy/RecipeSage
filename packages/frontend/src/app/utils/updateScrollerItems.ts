import type { IAdapter } from "ngx-ui-scroll";

export const updateScrollerItems = async <Item>({
  adapter,
  items,
  itemsPerRow,
  isCurrent,
}: {
  adapter: IAdapter<Item | Item[]>;
  items: Item[];
  itemsPerRow?: number;
  isCurrent: () => boolean;
}): Promise<void> => {
  const rows = itemsPerRow
    ? Array.from({ length: Math.ceil(items.length / itemsPerRow) }, (_, i) =>
        items.slice(i * itemsPerRow, (i + 1) * itemsPerRow),
      )
    : items;

  await adapter.relax();
  if (!isCurrent()) return;

  await adapter.update({
    predicate: ({ $index, data }) => {
      const rowItems = [rows[$index]].flat();
      const shownItems = [data].flat();
      const isUnchanged =
        rowItems.length === shownItems.length &&
        rowItems.every((item, i) => item === shownItems[i]);
      return isUnchanged || [rows[$index]];
    },
  });
  if (!isCurrent()) return;

  const newRows = rows.slice(adapter.bufferInfo.absMaxIndex + 1);
  if (newRows.length) await adapter.append({ items: newRows, eof: true });
};
