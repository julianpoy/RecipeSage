import {
  app,
  autoUpdater,
  dialog,
  type BrowserWindow,
  type Event,
  type MessageBoxOptions,
  type MessageBoxReturnValue,
} from "electron";
import { openInBrowser } from "./openInBrowser";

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

async function showManualUpdateMessage(
  getWindow: () => BrowserWindow | null,
): Promise<void> {
  const { response } = await showMessage(getWindow, {
    type: "warning",
    title: "Update Required",
    message: `This version of RecipeSage (${app.getVersion()}) is very old and no longer supported. Unexpected behavior may occur until you update. Please download the latest version.`,
    buttons: ["Download Update", "Continue"],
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
): Promise<void> {
  if (isUpdateRequired) return;
  isUpdateRequired = true;

  if (!isAutoUpdateSupported) {
    await showManualUpdateMessage(getWindow);
    return;
  }

  const { response } = await showMessage(getWindow, {
    type: "warning",
    title: "Update Required",
    message: `This version of RecipeSage (${app.getVersion()}) is very old and no longer supported. Unexpected behavior may occur until you update. If you select Update, RecipeSage will download the new version and then restart.`,
    buttons: ["Update", "Continue"],
    defaultId: 0,
    cancelId: 1,
  });

  if (response !== 0) return;

  const downloadedUpdate = await downloadUpdate();
  if (!downloadedUpdate) {
    await showManualUpdateMessage(getWindow);
    return;
  }

  autoUpdater.once("error", () => showManualUpdateMessage(getWindow));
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
    title: "Update Available",
    message: version
      ? `A new version of RecipeSage (${version}) has been downloaded. Restart to apply the update.`
      : "A new version of RecipeSage has been downloaded. Restart to apply the update.",
    buttons: ["Restart Now", "Later"],
    defaultId: 0,
    cancelId: 1,
  });

  if (response === 0) {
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
