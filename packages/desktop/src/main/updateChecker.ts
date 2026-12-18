import {
  app,
  autoUpdater,
  dialog,
  BrowserWindow,
  type Event,
  type MessageBoxOptions,
  type MessageBoxReturnValue,
} from "electron";
import { openInBrowser } from "./openInBrowser";
import { translate } from "./translate";

const S3_BASE = "https://static.recipesage.com/desktop";
const DOWNLOAD_PAGE = "https://recipesage.com/download";
const VERSION_PATTERN = /\d+\.\d+\.\d+.*$/;
const UPDATE_CHECK_INTERVAL = 4 * 60 * 60 * 1000;
const FIRST_RUN_UPDATE_CHECK_DELAY = 10 * 1000;

interface DownloadedUpdate {
  version: string | null;
}

let isAutoUpdateSupported = false;
let firstRunDelay: Promise<void> = Promise.resolve();
let isUpdateOffered = false;
let isUpdateRequired = false;
let updateDownload: Promise<DownloadedUpdate | null> | null = null;

function showMessage(
  getWindow: () => BrowserWindow | null,
  options: MessageBoxOptions,
): Promise<MessageBoxReturnValue> {
  const window = getWindow();
  return window
    ? dialog.showMessageBox(window, options)
    : dialog.showMessageBox(options);
}

function closeWindow(window: BrowserWindow): Promise<boolean> {
  return new Promise((resolve) => {
    const onClosed = () => resolve(true);
    const onPreventUnload = (event: Event) => {
      if (event.defaultPrevented) return;
      window.off("closed", onClosed);
      window.webContents.off("will-prevent-unload", onPreventUnload);
      resolve(false);
    };

    window.once("closed", onClosed);
    window.webContents.on("will-prevent-unload", onPreventUnload);
    window.close();
  });
}

async function closeAllWindows(): Promise<boolean> {
  const preventQuit = (event: Event) => event.preventDefault();
  app.on("before-quit", preventQuit);

  try {
    for (const window of BrowserWindow.getAllWindows()) {
      if (window.isDestroyed()) continue;
      if (!(await closeWindow(window))) return false;
    }
    await new Promise((resolve) => setImmediate(resolve));
    return true;
  } finally {
    app.off("before-quit", preventQuit);
  }
}

async function showManualUpdateMessage(
  getWindow: () => BrowserWindow | null,
): Promise<void> {
  const { response } = await showMessage(getWindow, {
    type: "warning",
    title: translate("desktop.update.required.title"),
    message: translate("desktop.update.required.manualMessage", {
      version: app.getVersion(),
    }),
    buttons: [
      translate("desktop.update.openDownloadPage"),
      translate("desktop.update.continue"),
    ],
    defaultId: 0,
    cancelId: 1,
  });

  if (response === 0) {
    await openInBrowser(DOWNLOAD_PAGE);
  }
}

function setupAutoUpdater(): void {
  const onSetupError = () => {
    isAutoUpdateSupported = false;
  };

  isAutoUpdateSupported = true;
  autoUpdater.on("error", () => undefined);
  autoUpdater.on("error", onSetupError);

  if (process.platform === "darwin") {
    autoUpdater.setFeedURL({
      url: `${S3_BASE}/prod/darwin/${process.arch}/RELEASES.json`,
      serverType: "json",
    });
  } else if (process.platform === "win32") {
    autoUpdater.setFeedURL({
      url: `${S3_BASE}/prod/win32/x64`,
    });
  } else {
    isAutoUpdateSupported = false;
  }

  autoUpdater.off("error", onSetupError);
}

async function findAndDownloadUpdate(): Promise<DownloadedUpdate | null> {
  await firstRunDelay;

  return new Promise((resolve) => {
    const finish = (downloadedUpdate: DownloadedUpdate | null) => {
      autoUpdater.off("update-downloaded", onDownloaded);
      autoUpdater.off("update-not-available", onNotDownloaded);
      autoUpdater.off("error", onNotDownloaded);
      resolve(downloadedUpdate);
    };
    const onDownloaded = (
      _event: Event,
      _releaseNotes: string,
      releaseName: string,
    ) => {
      const version = VERSION_PATTERN.exec(releaseName)?.[0] ?? null;
      finish({ version });
    };
    const onNotDownloaded = () => finish(null);

    autoUpdater.on("update-downloaded", onDownloaded);
    autoUpdater.on("update-not-available", onNotDownloaded);
    autoUpdater.on("error", onNotDownloaded);
    autoUpdater.checkForUpdates();
  });
}

function downloadUpdate(): Promise<DownloadedUpdate | null> {
  if (!isAutoUpdateSupported) return Promise.resolve(null);

  updateDownload ??= findAndDownloadUpdate().then((downloadedUpdate) => {
    if (!downloadedUpdate) updateDownload = null;
    return downloadedUpdate;
  });

  return updateDownload;
}

export async function showUpdateRequiredMessage(
  getWindow: () => BrowserWindow | null,
  createWindow: () => BrowserWindow,
): Promise<void> {
  if (isUpdateRequired) return;
  isUpdateRequired = true;

  if (!isAutoUpdateSupported) {
    await showManualUpdateMessage(getWindow);
    return;
  }

  const { response } = await showMessage(getWindow, {
    type: "warning",
    title: translate("desktop.update.required.title"),
    message: translate("desktop.update.required.automaticMessage", {
      version: app.getVersion(),
    }),
    buttons: [
      translate("desktop.update.installUpdate"),
      translate("desktop.update.continue"),
    ],
    defaultId: 0,
    cancelId: 1,
  });

  if (response !== 0) return;

  const downloadedUpdate = await downloadUpdate();
  if (!downloadedUpdate) {
    await showManualUpdateMessage(getWindow);
    return;
  }

  if (!(await closeAllWindows())) return;

  autoUpdater.once("error", () => {
    createWindow();
    showManualUpdateMessage(getWindow);
  });
  autoUpdater.quitAndInstall();
}

async function offerUpdate(
  getWindow: () => BrowserWindow | null,
): Promise<void> {
  const downloadedUpdate = await downloadUpdate();
  if (!downloadedUpdate || isUpdateOffered || isUpdateRequired) return;
  isUpdateOffered = true;

  const { version } = downloadedUpdate;
  const { response } = await showMessage(getWindow, {
    type: "info",
    title: translate("desktop.update.available.title"),
    message: version
      ? translate("desktop.update.available.messageWithVersion", {
          version,
        })
      : translate("desktop.update.available.message"),
    buttons: [
      translate("desktop.update.restart"),
      translate("desktop.update.later"),
    ],
    defaultId: 0,
    cancelId: 1,
  });

  if (response === 0 && (await closeAllWindows())) {
    autoUpdater.quitAndInstall();
  }
}

function checkForUpdates(getWindow: () => BrowserWindow | null): void {
  offerUpdate(getWindow);
  setTimeout(() => checkForUpdates(getWindow), UPDATE_CHECK_INTERVAL);
}

export function startUpdateChecker(
  getWindow: () => BrowserWindow | null,
): void {
  setupAutoUpdater();

  if (process.argv.includes("--squirrel-firstrun")) {
    firstRunDelay = new Promise((resolve) =>
      setTimeout(resolve, FIRST_RUN_UPDATE_CHECK_DELAY),
    );
  }

  checkForUpdates(getWindow);
}
