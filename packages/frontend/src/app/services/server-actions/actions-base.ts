import { Signal, inject, signal } from "@angular/core";
import * as Sentry from "@sentry/browser";
import { TRPCClientError } from "@trpc/client";
import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@recipesage/trpc";

import { TRPCService } from "../trpc.service";
import { ErrorHandlers } from "../http-error-handler.service";
import { SyncService } from "../sync.service";
import { SearchService } from "../search.service";
import { offlineModeState } from "../offlineModeState";
import { appIdbStorageManager } from "../../utils/appIdbStorageManager";

const SLOW_READ_PROMPT_MS = 5_000;

export type RouterInputs = inferRouterInputs<AppRouter>;
export type RouterOutputs = inferRouterOutputs<AppRouter>;

export type QueryStatus = "loading" | "ready" | "error" | "notFound";

export type RefreshableSignal<T> = {
  value: Signal<T | undefined>;
  status: Signal<QueryStatus>;
  refresh: () => Promise<void>;
  reset: () => void;
};

export type ExecuteQueryOptions = {
  timeoutMs?: number;
  promptOnSlowRead?: boolean;
};

export type ExecuteQueryAsSignalOptions = {
  timeoutMs?: number;
  lazy?: boolean;
};

export abstract class ActionsBase {
  protected trpcService = inject(TRPCService);
  protected syncService = inject(SyncService);
  protected searchService = inject(SearchService);

  protected get trpc() {
    return this.trpcService.trpc;
  }

  protected async runOfflineFallback<T>(
    fallback: () => Promise<T | undefined>,
  ): Promise<T | undefined> {
    try {
      return await fallback();
    } catch (fe) {
      console.warn("Local fallback failed", fe);
      return undefined;
    }
  }

  private handleOfflineModeBlocked(errorHandlers?: ErrorHandlers): undefined {
    const handler = errorHandlers?.["0"] ?? errorHandlers?.["*"];
    if (handler) {
      handler(new Error("Offline mode enabled"));
      return undefined;
    }
    offlineModeState.showBlockedError();
    return undefined;
  }

  protected async hasCompletedSync(): Promise<boolean> {
    return !!(await appIdbStorageManager.getLastSync());
  }

  protected isNotFoundError(error: unknown): boolean {
    return error instanceof TRPCClientError && error.data?.httpStatus === 404;
  }

  protected shouldAttemptFallback(error: unknown): boolean {
    if (!(error instanceof TRPCClientError)) return true;
    const statusCode = error.data?.httpStatus;
    if (statusCode === undefined) return true;
    return statusCode >= 500;
  }

  protected async executeQuery<T>(
    invoke: () => Promise<T>,
    fallback: () => Promise<T | undefined>,
    errorHandlers?: ErrorHandlers,
    options?: ExecuteQueryOptions,
  ): Promise<T | undefined> {
    const { timeoutMs = 10000, promptOnSlowRead = true } = options || {};

    if (offlineModeState.enabled) {
      return this.runOfflineFallback(fallback);
    }

    const networkPromise = invoke();
    networkPromise.catch(() => {});

    const slowHandle = promptOnSlowRead
      ? setTimeout(() => {
          offlineModeState.notifySlowRead();
        }, SLOW_READ_PROMPT_MS)
      : undefined;

    const offlineWaiter = offlineModeState.whenEnabled();

    const timeoutPromise = new Promise<void>((resolve) => {
      setTimeout(() => resolve(), timeoutMs);
    });

    try {
      const winner = await Promise.race([
        networkPromise.then(
          (result) => ({ kind: "network" as const, result }),
          (error) => ({ kind: "network-error" as const, error }),
        ),
        timeoutPromise.then(() => ({ kind: "timeout" as const })),
        offlineWaiter.promise.then(() => ({ kind: "offline" as const })),
      ]);

      if (winner.kind === "offline") {
        return this.runOfflineFallback(fallback);
      }

      if (winner.kind === "network") {
        return winner.result;
      }

      if (winner.kind === "network-error") {
        if (this.shouldAttemptFallback(winner.error)) {
          try {
            const fallbackResult = await fallback();
            if (fallbackResult !== undefined) {
              return fallbackResult;
            }
          } catch (fe) {
            console.warn("Local fallback failed", fe);
          }
        }
        return this.trpcService.handle(
          Promise.reject(winner.error),
          errorHandlers,
        );
      }

      try {
        const fallbackResult = await fallback();
        if (fallbackResult !== undefined) {
          return fallbackResult;
        }
      } catch (fe) {
        console.warn("Local fallback failed", fe);
      }

      try {
        return await networkPromise;
      } catch (e) {
        return this.trpcService.handle(Promise.reject(e), errorHandlers);
      }
    } finally {
      clearTimeout(slowHandle);
      offlineWaiter.dispose();
    }
  }

  protected async executeMutation<T>(
    invoke: () => Promise<T>,
    onSuccess: (result: T) => void,
    errorHandlers?: ErrorHandlers,
  ): Promise<T | undefined> {
    if (offlineModeState.enabled) {
      return this.handleOfflineModeBlocked(errorHandlers);
    }
    try {
      const result = await invoke();
      onSuccess(result);
      return result;
    } catch (e) {
      return this.trpcService.handle(Promise.reject(e), errorHandlers);
    }
  }

  protected async executeMutationWithFallback<T>(
    invoke: () => Promise<T>,
    onSuccess: (result: T) => void,
    fallback: () => Promise<T>,
    errorHandlers?: ErrorHandlers,
  ): Promise<T | undefined> {
    if (offlineModeState.enabled) {
      try {
        return await fallback();
      } catch (fe) {
        console.warn("Offline mutation fallback failed", fe);
        return this.handleOfflineModeBlocked(errorHandlers);
      }
    }
    try {
      const result = await invoke();
      onSuccess(result);
      return result;
    } catch (e) {
      if (this.shouldAttemptFallback(e)) {
        try {
          return await fallback();
        } catch (fe) {
          console.warn("Mutation fallback failed", fe);
          Sentry.captureException(fe);
        }
      }
      return this.trpcService.handle(Promise.reject(e), errorHandlers);
    }
  }

  protected passThrough<T>(
    invoke: () => Promise<T>,
    errorHandlers?: ErrorHandlers,
  ): Promise<T | undefined> {
    if (offlineModeState.enabled) {
      return Promise.resolve(this.handleOfflineModeBlocked(errorHandlers));
    }
    return this.trpcService.handle(invoke(), errorHandlers);
  }

  protected executeQueryAsSignal<T>(
    invoke: () => Promise<T>,
    fallback: () => Promise<T | undefined>,
    errorHandlers?: ErrorHandlers,
    options?: ExecuteQueryAsSignalOptions,
  ): RefreshableSignal<T> {
    const { timeoutMs = 10000, lazy = false } = options || {};
    const result = signal<T | undefined>(undefined);
    const status = signal<QueryStatus>("loading");
    let generation = 0;

    const run = (): Promise<void> => {
      const myGeneration = ++generation;
      const isCurrent = () => myGeneration === generation;
      status.set("loading");

      const settleStatus = () => {
        status.set(result() === undefined ? "error" : "ready");
      };

      const applyLocal = async () => {
        const cached = await this.runOfflineFallback(fallback);
        if (!isCurrent()) return;
        if (cached !== undefined) result.set(cached);
        settleStatus();
      };

      if (offlineModeState.enabled) {
        return applyLocal();
      }

      const networkPromise = invoke();

      const cachePromise = this.runOfflineFallback(fallback).then((cached) => {
        if (isCurrent() && cached !== undefined && result() === undefined) {
          result.set(cached);
        }
      });

      const networkSettled = networkPromise.then(
        (fresh) => {
          if (!isCurrent()) return;
          result.set(fresh);
          status.set("ready");
        },
        async (e) => {
          await cachePromise;
          if (!isCurrent()) return;
          if (this.isNotFoundError(e)) {
            result.set(undefined);
            status.set("notFound");
            this.trpcService.handle(Promise.reject(e), errorHandlers);
            return;
          }
          if (result() === undefined || !this.shouldAttemptFallback(e)) {
            this.trpcService.handle(Promise.reject(e), errorHandlers);
          } else {
            console.warn("Network fetch failed; using cached value", e);
          }
          settleStatus();
        },
      );

      const slowHandle = setTimeout(() => {
        if (isCurrent() && result() === undefined) {
          offlineModeState.notifySlowRead();
        }
      }, SLOW_READ_PROMPT_MS);

      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
      const timedOut = new Promise<void>((resolve) => {
        timeoutHandle = setTimeout(resolve, timeoutMs);
      })
        .then(() => cachePromise)
        .then(() => (result() === undefined ? networkSettled : undefined));

      const offlineWaiter = offlineModeState.whenEnabled();
      const switchedOffline = offlineWaiter.promise.then(applyLocal);

      return Promise.race([networkSettled, timedOut, switchedOffline]).finally(
        () => {
          clearTimeout(slowHandle);
          clearTimeout(timeoutHandle);
          offlineWaiter.dispose();
        },
      );
    };

    let initialRun: Promise<void> | undefined = lazy
      ? undefined
      : run().finally(() => {
          initialRun = undefined;
        });

    const refresh = (): Promise<void> => {
      if (initialRun) {
        const pending = initialRun;
        initialRun = undefined;
        return pending;
      }
      return run();
    };

    const reset = () => {
      generation++;
      initialRun = undefined;
      result.set(undefined);
      status.set("loading");
    };

    return {
      value: result.asReadonly(),
      status: status.asReadonly(),
      refresh,
      reset,
    };
  }
}
