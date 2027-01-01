/// <reference lib="webworker" />

"use strict";

declare let self: ServiceWorkerGlobalScope;

import * as Sentry from "@sentry/browser";

const SUPPRESSED_WORKBOX_ERROR_CODES = ["no-response"] as const;

const checkSuppressedError = (error: unknown) => {
  if (!error || typeof error !== "object") return false;

  const name =
    "name" in error && typeof error.name === "string" ? error.name : undefined;
  const message =
    "message" in error && typeof error.message === "string"
      ? error.message
      : undefined;

  return SUPPRESSED_WORKBOX_ERROR_CODES.some(
    (code) => name === code || message?.startsWith(`${code} ::`),
  );
};

if (process.env.ENVIRONMENT !== "selfhost") {
  const hostname = self.location.hostname;

  let environment = process.env.ENVIRONMENT;
  if (environment === "production" && hostname.startsWith("beta.")) {
    // We don't do separate builds for beta/production, so hostname check is the best
    // approach
    environment = "beta";
  }

  Sentry.init({
    release: process.env.APP_VERSION,
    environment,
    dsn: "https://f6bf39d644968626a9d7207fe3ae58fd@o158500.ingest.us.sentry.io/4510138109853696",
    transport: Sentry.makeBrowserOfflineTransport(Sentry.makeFetchTransport),

    tracesSampleRate: 1,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: {
        request: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
        response: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
      },
      httpBodies: [],
      urlQueryParams: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      graphQL: { document: false, variables: false },
    },
    beforeSend(event, hint) {
      if (checkSuppressedError(hint.originalException)) return null;
      return event;
    },
  });
}

import { registerRoute, NavigationRoute } from "workbox-routing";
import { precacheAndRoute, cleanupOutdatedCaches } from "workbox-precaching";
import { clientsClaim } from "workbox-core";
import type { WorkboxPlugin } from "workbox-core";
import {
  CacheFirst,
  NetworkFirst,
  StaleWhileRevalidate,
} from "workbox-strategies";
import { CacheExpiration, ExpirationPlugin } from "workbox-expiration";
import { initializeApp } from "firebase/app";
import {
  getMessaging,
  isSupported as isMessagingSupported,
} from "firebase/messaging/sw";
import { SWMessageType } from "./app/utils/localDb/sendMessageToSW";
import { DebugStoreService } from "./app/services/debugStore.service";
import { BASE_CACHE_NAME, LANG_CACHE_NAME } from "./app/utils/swCacheNames";

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

const MAX_OFFLINE_APP_AGE = 14; // Days
const MAX_LANGUAGE_AGE = 14; // Days
const INDEX_NETWORK_TIMEOUT_SECONDS = 1.5;
const LEGACY_API_CACHE_NAME = "api-cache";

/**
 * We load the full response here to workaround this:
 * https://github.com/GoogleChromeLabs/sw-toolbox/issues/221
 */
const drainResponseBodyPlugin: WorkboxPlugin = {
  fetchDidSucceed: async ({ response }) => {
    if (!response.body) return response;

    await response.clone().arrayBuffer();

    return response;
  },
};

const indexStrategy = new NetworkFirst({
  cacheName: BASE_CACHE_NAME,
  networkTimeoutSeconds: INDEX_NETWORK_TIMEOUT_SECONDS,
  fetchOptions: {
    cache: "no-cache",
  },
  plugins: [
    drainResponseBodyPlugin,
    new ExpirationPlugin({
      maxAgeSeconds: 60 * 60 * 24 * MAX_OFFLINE_APP_AGE,
    }),
  ],
});

const langStrategy = new StaleWhileRevalidate({
  cacheName: LANG_CACHE_NAME,
  fetchOptions: {
    cache: "no-cache",
  },
  plugins: [
    new ExpirationPlugin({
      maxAgeSeconds: 60 * 60 * 24 * MAX_LANGUAGE_AGE,
      maxEntries: 25,
    }),
  ],
});

registerRoute(
  new NavigationRoute(
    (options) =>
      indexStrategy.handle({
        request: new Request("/app/index.html", { cache: "no-cache" }),
        event: options.event,
      }),
    { allowlist: [/^\/app(\/|$)/] },
  ),
);

const astroStrategy = new StaleWhileRevalidate({
  cacheName: "astro-pages",
  plugins: [
    new ExpirationPlugin({
      maxAgeSeconds: 60 * 60 * 24 * MAX_OFFLINE_APP_AGE,
    }),
  ],
});

registerRoute(
  ({ url, request }) =>
    url.origin === self.location.origin &&
    request.mode === "navigate" &&
    !url.pathname.startsWith("/app/"),
  astroStrategy,
);

registerRoute(
  ({ url }) =>
    url.origin === self.location.origin &&
    (url.pathname === "/manifest.json" ||
      url.pathname === "/robots.txt" ||
      url.pathname === "/sitemap.xml"),
  astroStrategy,
);

registerRoute(
  ({ url }) =>
    url.origin === self.location.origin && url.pathname.startsWith("/_astro/"),
  new CacheFirst({ cacheName: "astro-assets" }),
);

clientsClaim();

self.addEventListener("install", async (event) => {
  event.waitUntil(
    caches
      .open(BASE_CACHE_NAME)
      .then((cache) =>
        cache.add(new Request("/app/index.html", { cache: "reload" })),
      )
      .catch((e) => {
        console.error(e);
      }),
  );

  const [, langWarmDone] = langStrategy.handleAll({
    request: new Request(
      `/app/assets/i18n/en-us.json?version=${process.env.APP_VERSION}`,
    ),
    event,
  });

  event.waitUntil(
    langWarmDone.catch((e) => {
      console.error(e);
    }),
  );

  self.skipWaiting();
});

const deleteLegacyApiCache = async () => {
  await caches.delete(LEGACY_API_CACHE_NAME);
  await new CacheExpiration(LEGACY_API_CACHE_NAME, { maxEntries: 1 }).delete();
};

self.addEventListener("activate", (event) => {
  event.waitUntil(
    deleteLegacyApiCache().catch((e) => {
      console.error(e);
    }),
  );
});

const debugStore = new DebugStoreService();

addEventListener("message", async (event) => {
  if (!event.data?.type) {
    console.error("Unexpected message without data|type", event);
    return;
  }

  switch (event.data.type) {
    case SWMessageType.GetDebugDump: {
      const responsePort = event.ports[0];
      if (!responsePort) {
        console.error("No response port for getDebugDump");
        return;
      }

      const debugDump = debugStore.createSWDebugDump();
      responsePort.postMessage(JSON.parse(JSON.stringify(debugDump)));

      break;
    }
    default: {
      console.warn("Unhandled SW message", event);
    }
  }
});

registerRoute(/\/app\/index\.html$/, indexStrategy);

registerRoute(/\/app\/assets\/i18n\//, langStrategy);

// S3 assets don't share ID's so we can cache them indefinitely
// Limit the cache to a maximum number of entries so as not to consume too much storage
const imageStrategy = new CacheFirst({
  cacheName: "s3-image-cache",
  plugins: [
    new ExpirationPlugin({
      maxEntries: 200,
      purgeOnQuotaError: true, // Clear the image cache if we exceed the browser cache limit
    }),
  ],
});

registerRoute(/^https:\/\/chefbook-prod[^/]*\.amazonaws\.com\//, imageStrategy);

registerRoute(/\/api\/images\/filesystem\//, imageStrategy);

const initializeFirebase = async () => {
  const firebaseApp = initializeApp({
    appId: "1:1064631313987:android:b6ca7a14265a6a01",
    apiKey: "AIzaSyANy7PbiPae7dmi4yYockrlvQz3tEEIkL0",
    projectId: "chef-book",
    messagingSenderId: "1064631313987",
  });

  const isSupported = await isMessagingSupported();
  if (!isSupported) {
    console.log("Firebase cloud messaging is not supported");
    return;
  }

  getMessaging(firebaseApp);
};

initializeFirebase().catch((e) => {
  console.error(e);
});

self.addEventListener("notificationclick", (event) => {
  const route = event.notification.data?.route;
  if (typeof route !== "string" || !route) return;

  event.notification.close();
  const url = new URL(`/app${route}`, self.location.origin);

  event.waitUntil(
    (async () => {
      const [windowClient] = await self.clients.matchAll({ type: "window" });
      if (windowClient) {
        await windowClient.focus();
        await windowClient.navigate(url.href);
        return;
      }
      await self.clients.openWindow(url.href);
    })(),
  );
});

console.log("Service worker mounted");
