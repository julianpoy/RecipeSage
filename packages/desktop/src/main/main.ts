import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  net,
  Notification,
  protocol,
} from "electron";
import type { BrowserWindowConstructorOptions, WebContents } from "electron";
import path from "path";
import fs from "fs/promises";
import { pathToFileURL } from "url";
import { fetchLatestLinuxVersion } from "./fetchLatestLinuxVersion";
import { fetchVersionManifest } from "./fetchVersionManifest";
import { getRendererDir } from "./getRendererDir";
import { handleSquirrelEvent } from "./handleSquirrelEvent";
import { openInBrowser } from "./openInBrowser";
import { showUpdateRequiredMessage } from "./showUpdateRequiredMessage";
import { startUpdateChecker } from "./startUpdateChecker";
import { timerAlarms } from "./timerAlarms";
import { setTranslationLanguage, translate } from "./translate";
import type { DesktopNotification } from "./DesktopNotification";

declare const process: NodeJS.Process & { resourcesPath: string };

const isDev = !app.isPackaged && process.env.NODE_ENV === "development";
const WEBUI_URL = process.env.WEBUI_URL;

const RENDERER_SCHEME = "recipesage-app";
const RENDERER_HOST = "desktop";
const PROTOCOL_SCHEME = "recipesage";
const BASE_HREF = "/app/";
const SIGN_IN_ROUTE = "/auth/login";
const SIGN_IN_URL_PATTERN = /\/auth\/redirect-(google|apple)\?/;
const IMAGE_CACHE_PATH_PATTERN =
  /^image-cache\/[0-9a-f]{64}(\.(jpe?g|png|webp|gif|avif))?$/;

protocol.registerSchemesAsPrivileged([
  {
    scheme: RENDERER_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

function registerAsProtocolClient(): void {
  if (process.defaultApp) {
    if (process.argv.length >= 2) {
      app.setAsDefaultProtocolClient(PROTOCOL_SCHEME, process.execPath, [
        path.resolve(process.argv[1]),
      ]);
    }
  } else {
    app.setAsDefaultProtocolClient(PROTOCOL_SCHEME);
  }
}

const shownNotifications = new Map<string, Notification>();
let signInWindow: BrowserWindow | null = null;
let stopUpdateChecker: (() => void) | null = null;

function resolveImageCachePath(cachePath: string): string | null {
  if (!IMAGE_CACHE_PATH_PATTERN.test(cachePath)) return null;
  return path.join(app.getPath("userData"), cachePath);
}

function sendWhenLoaded(
  window: BrowserWindow,
  channel: string,
  message: string,
): void {
  if (window.webContents.isLoadingMainFrame()) {
    window.webContents.once("did-finish-load", () =>
      window.webContents.send(channel, message),
    );
  } else {
    window.webContents.send(channel, message);
  }
}

function showWindow(window: BrowserWindow): void {
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

function handleProtocolUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== `${PROTOCOL_SCHEME}:`) return false;
    if (parsed.hostname !== "auth") return false;

    const code = parsed.searchParams.get("code");
    if (!code) return false;

    const targetWindow =
      BrowserWindow.getAllWindows().find((window) => window === signInWindow) ??
      getTargetWindow() ??
      createWindow(SIGN_IN_ROUTE);
    sendWhenLoaded(targetWindow, "auth-code", code);
    showWindow(targetWindow);
    return true;
  } catch {
    // Ignore malformed URLs
    return false;
  }
}

function getWindowOptions(): BrowserWindowConstructorOptions {
  return {
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    title: "RecipeSage",
    autoHideMenuBar: true,
    titleBarStyle: "default",
    tabbingIdentifier: "recipesage",
    icon: app.isPackaged
      ? path.join(process.resourcesPath, "icons", "recipesage.png")
      : path.join(__dirname, "../../icons/recipesage.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  };
}

function isAppUrl(url: string): boolean {
  const appUrl = new URL(
    isDev && WEBUI_URL ? WEBUI_URL : `${RENDERER_SCHEME}://${RENDERER_HOST}/`,
  );
  const { protocol, host, pathname } = new URL(url);

  return (
    protocol === appUrl.protocol &&
    host === appUrl.host &&
    pathname.startsWith(BASE_HREF)
  );
}

function setupNavigationHandlers(webContents: WebContents): void {
  webContents.setWindowOpenHandler(({ url }) => {
    if (isAppUrl(url)) {
      return {
        action: "allow",
        outlivesOpener: true,
        overrideBrowserWindowOptions: getWindowOptions(),
      };
    }

    if (
      url.startsWith("http://") ||
      url.startsWith("https://") ||
      url.startsWith("mailto:")
    ) {
      if (SIGN_IN_URL_PATTERN.test(url)) {
        signInWindow = BrowserWindow.fromWebContents(webContents);
      }
      openInBrowser(url);
    }
    return { action: "deny" };
  });

  webContents.on("did-create-window", (childWindow) => {
    setupNavigationHandlers(childWindow.webContents);
    setupUnsavedChangesPrompt(childWindow);
    setupTimerClosePrompt(childWindow);
  });

  webContents.on("will-navigate", (event) => {
    if (isAppUrl(event.url)) return;

    if (event.url.startsWith("http://") || event.url.startsWith("https://")) {
      event.preventDefault();
      openInBrowser(event.url);
    }
  });
}

function setupUnsavedChangesPrompt(window: BrowserWindow): void {
  window.webContents.on("will-prevent-unload", (event) => {
    const response = dialog.showMessageBoxSync(window, {
      type: "question",
      title: translate("desktop.unsavedChanges.title"),
      message: translate("services.unsavedChanges.message"),
      buttons: [
        translate("desktop.unsavedChanges.leave"),
        translate("desktop.unsavedChanges.stay"),
      ],
      defaultId: 1,
      cancelId: 1,
    });

    if (response === 0) event.preventDefault();
  });
}

function setupTimerClosePrompt(window: BrowserWindow): void {
  window.on("close", (event) => {
    if (process.platform === "darwin") return;
    if (BrowserWindow.getAllWindows().length > 1) return;
    if (!timerAlarms.confirmStop(window)) event.preventDefault();
  });
}

function createWindow(route = "/"): BrowserWindow {
  const window = new BrowserWindow(getWindowOptions());

  setupNavigationHandlers(window.webContents);
  setupUnsavedChangesPrompt(window);
  setupTimerClosePrompt(window);

  const relativeRoute = route.replace(/^\//, "");
  if (isDev && WEBUI_URL) {
    window.loadURL(new URL(relativeRoute, WEBUI_URL).toString());
    window.webContents.openDevTools();
  } else {
    window.loadURL(
      `${RENDERER_SCHEME}://${RENDERER_HOST}${BASE_HREF}${relativeRoute}`,
    );
  }

  return window;
}

function getTargetWindow(): BrowserWindow | null {
  return (
    BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null
  );
}

function startApp(): void {
  if (isDev && !WEBUI_URL) throw new Error("WEBUI_URL must be provided");

  registerAsProtocolClient();

  let startupProtocolUrl = process.argv.find((arg) =>
    arg.startsWith(`${PROTOCOL_SCHEME}://`),
  );

  app.on("second-instance", (_event, argv) => {
    const protocolUrl = argv.find((arg) =>
      arg.startsWith(`${PROTOCOL_SCHEME}://`),
    );
    if (protocolUrl && handleProtocolUrl(protocolUrl)) return;

    const targetWindow = getTargetWindow();
    if (targetWindow) showWindow(targetWindow);
  });

  app.on("open-url", (event, url) => {
    event.preventDefault();
    if (app.isReady()) {
      handleProtocolUrl(url);
    } else {
      startupProtocolUrl = url;
    }
  });

  app.whenReady().then(() => {
    const rendererDir = getRendererDir();

    ipcMain.handle(
      "show-notification",
      (_event, notification: DesktopNotification) => {
        if (!Notification.isSupported()) return;

        shownNotifications.get(notification.tag)?.close();

        const nativeNotification = new Notification({
          title: notification.title,
          body: notification.body,
        });

        const forgetNotification = () => {
          if (shownNotifications.get(notification.tag) === nativeNotification) {
            shownNotifications.delete(notification.tag);
          }
        };

        shownNotifications.set(notification.tag, nativeNotification);
        nativeNotification.on("close", ({ reason }) => {
          if (reason !== "timedOut") forgetNotification();
        });
        nativeNotification.on("failed", forgetNotification);

        nativeNotification.on("click", () => {
          forgetNotification();

          const targetWindow = getTargetWindow();
          if (!targetWindow) {
            createWindow(notification.route);
            return;
          }

          showWindow(targetWindow);
          if (notification.route) {
            sendWhenLoaded(
              targetWindow,
              "notification-click",
              notification.route,
            );
          }
        });

        nativeNotification.show();
      },
    );

    timerAlarms.setup({
      getSoundWindow: () => getTargetWindow() ?? createWindow(),
      showAppWindow: () => {
        const targetWindow = getTargetWindow();
        if (targetWindow) {
          showWindow(targetWindow);
        } else {
          createWindow();
        }
      },
    });

    ipcMain.handle("fetch-version-manifest", () => fetchVersionManifest());

    ipcMain.handle("fetch-latest-linux-version", () =>
      fetchLatestLinuxVersion(),
    );

    ipcMain.handle("show-update-required-message", () => {
      stopUpdateChecker?.();
      showUpdateRequiredMessage(getTargetWindow, createWindow);
    });

    ipcMain.handle("set-language", (_event, language: string) =>
      setTranslationLanguage(language),
    );

    ipcMain.handle(
      "image-cache-write",
      async (_event, cachePath: string, data: Uint8Array) => {
        const filePath = resolveImageCachePath(cachePath);
        if (!filePath) throw new Error("Invalid image cache path");

        await fs.mkdir(path.dirname(filePath), { recursive: true });
        await fs.writeFile(filePath, data);
      },
    );

    ipcMain.handle("image-cache-delete", async (_event, cachePath: string) => {
      const filePath = resolveImageCachePath(cachePath);
      if (!filePath) return;

      await fs.rm(filePath, { force: true });
    });

    protocol.handle(RENDERER_SCHEME, async (req) => {
      const url = new URL(req.url);

      if (url.host !== RENDERER_HOST) {
        return new Response("Not Found", { status: 404 });
      }

      const imageCacheFilePath = resolveImageCachePath(
        url.pathname.replace(/^\//, ""),
      );
      if (imageCacheFilePath) {
        try {
          await fs.access(imageCacheFilePath);
          return net.fetch(pathToFileURL(imageCacheFilePath).toString());
        } catch {
          return new Response("Not Found", { status: 404 });
        }
      }

      let pathname = decodeURIComponent(url.pathname);
      if (pathname.startsWith(BASE_HREF)) {
        pathname = pathname.slice(BASE_HREF.length);
      } else if (pathname === BASE_HREF.replace(/\/$/, "")) {
        pathname = "";
      } else {
        pathname = pathname.replace(/^\//, "");
      }
      if (pathname === "") pathname = "index.html";

      const resolved = path.resolve(rendererDir, pathname);
      const relative = path.relative(rendererDir, resolved);
      if (relative.startsWith("..") || path.isAbsolute(relative)) {
        return new Response("Not Found", { status: 404 });
      }

      try {
        await fs.access(resolved);
        return net.fetch(pathToFileURL(resolved).toString());
      } catch {
        const isPageRequest = req.headers.get("accept")?.includes("text/html");
        if (isPageRequest || !path.extname(resolved)) {
          return net.fetch(
            pathToFileURL(path.join(rendererDir, "index.html")).toString(),
          );
        }
        return new Response("Not Found", { status: 404 });
      }
    });

    if (startupProtocolUrl) handleProtocolUrl(startupProtocolUrl);
    if (BrowserWindow.getAllWindows().length === 0) createWindow();

    if (app.isPackaged) {
      stopUpdateChecker = startUpdateChecker(getTargetWindow);
    }

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on("before-quit", (event) => {
    if (!timerAlarms.confirmStop(getTargetWindow() ?? undefined)) {
      event.preventDefault();
    }
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
}

if (!handleSquirrelEvent(PROTOCOL_SCHEME)) {
  if (app.requestSingleInstanceLock()) {
    startApp();
  } else {
    app.quit();
  }
}
