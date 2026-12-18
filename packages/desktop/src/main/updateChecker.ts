import {
  app,
  autoUpdater,
  dialog,
  net,
  type BrowserWindow,
  type Event,
  type MessageBoxOptions,
  type MessageBoxReturnValue,
} from "electron";
import { openInBrowser } from "./openInBrowser";

const S3_BASE = "https://static.recipesage.com/desktop";
const MANIFEST_URL = `${S3_BASE}/prod-versions.json`;
const DOWNLOAD_PAGE = "https://recipesage.com/download";
const VERSION_PATTERN = /\d+\.\d+\.\d+.*$/;
const UPDATE_CHECK_INTERVAL = 4 * 60 * 60 * 1000;

interface VersionManifest {
  minimumVersion: string;
}

interface DownloadedUpdate {
  version: string | null;
}

let isAutoUpdateSupported = false;
let shouldSkipUpdateOffer = false;
let updateDownload: Promise<DownloadedUpdate | null> | null = null;

function compareSemver(a: string, b: string): number {
  const aParts = a.split("-")[0].split(".").map(Number);
  const bParts = b.split("-")[0].split(".").map(Number);

  for (let i = 0; i < Math.max(aParts.length, bParts.length); i++) {
    const diff = (aParts[i] ?? 0) - (bParts[i] ?? 0);
    if (diff !== 0) return diff;
  }

  return 0;
}

async function fetchVersionManifest(): Promise<VersionManifest | null> {
  try {
    const response = await net.fetch(MANIFEST_URL);
    if (!response.ok) return null;
    const data = await response.json();
    const minimumVersion = data?.minimumVersion;
    if (typeof minimumVersion !== "string") return null;
    return { minimumVersion };
  } catch {
    return null;
  }
}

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
    message: `This version of RecipeSage (${app.getVersion()}) is no longer supported. Please download the latest version.`,
    buttons: ["Download Update", "Quit"],
    defaultId: 0,
  });

  if (response === 0) {
    await openInBrowser(DOWNLOAD_PAGE);
  }

  app.quit();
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

function downloadUpdate(): Promise<DownloadedUpdate | null> {
  if (!isAutoUpdateSupported) return Promise.resolve(null);

  updateDownload ??= new Promise<DownloadedUpdate | null>((resolve) => {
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
  }).then((downloadedUpdate) => {
    if (!downloadedUpdate) updateDownload = null;
    return downloadedUpdate;
  });

  return updateDownload;
}

async function offerUpdate(
  getWindow: () => BrowserWindow | null,
): Promise<void> {
  const downloadedUpdate = await downloadUpdate();
  if (!downloadedUpdate || shouldSkipUpdateOffer) return;
  shouldSkipUpdateOffer = true;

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

async function checkForUpdates(
  getWindow: () => BrowserWindow | null,
): Promise<void> {
  const manifest = await fetchVersionManifest();
  if (
    manifest &&
    compareSemver(app.getVersion(), manifest.minimumVersion) < 0
  ) {
    shouldSkipUpdateOffer = true;
    await showManualUpdateMessage(getWindow);
    return;
  }

  offerUpdate(getWindow);
  setTimeout(() => checkForUpdates(getWindow), UPDATE_CHECK_INTERVAL);
}

export function startUpdateChecker(
  getWindow: () => BrowserWindow | null,
): void {
  setupAutoUpdater();
  checkForUpdates(getWindow);
}
