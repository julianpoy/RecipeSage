import { signal } from "@angular/core";

export const createBusyState = () => {
  const busy = signal(false);

  const run = async <T>(task: () => Promise<T>): Promise<T | undefined> => {
    if (busy()) return undefined;

    busy.set(true);
    try {
      return await task();
    } finally {
      busy.set(false);
    }
  };

  return {
    busy: busy.asReadonly(),
    run,
  };
};
