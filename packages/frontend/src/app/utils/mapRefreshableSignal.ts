import { computed } from "@angular/core";

import type { RefreshableSignal } from "../services/server-actions/actions-base";

export const mapRefreshableSignal = <T, U>(
  query: RefreshableSignal<T>,
  mapValue: (value: T) => U,
): RefreshableSignal<U> => ({
  ...query,
  value: computed(() => {
    const value = query.value();
    return value === undefined ? undefined : mapValue(value);
  }),
});
