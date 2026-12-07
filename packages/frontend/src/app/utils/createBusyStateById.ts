import { signal } from "@angular/core";

export const createBusyStateById = () => {
  const busyIds = signal<ReadonlySet<string>>(new Set());

  const isBusy = (id: string) => busyIds().has(id);

  const isAnyBusy = () => busyIds().size > 0;

  const run = async <T>(
    id: string,
    task: () => Promise<T>,
  ): Promise<T | undefined> => {
    if (busyIds().has(id)) return undefined;

    busyIds.update((ids) => new Set(ids).add(id));
    try {
      return await task();
    } finally {
      busyIds.update((ids) => {
        const remainingIds = new Set(ids);
        remainingIds.delete(id);
        return remainingIds;
      });
    }
  };

  return {
    isBusy,
    isAnyBusy,
    run,
  };
};
