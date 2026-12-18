import {
  app,
  autoUpdater,
  dialog,
  net,
  shell,
  type BrowserWindow,
  type Event,
  type MessageBoxOptions,
  type MessageBoxReturnValue,
} from "electron";

const S3_BASE = "https://static.recipesage.com/desktop";
const MANIFEST_URL = `${S3_BASE}/prod-versions.json`;
const DOWNLOAD_PAGE = "https://recipesage.com/download";
const UPDATE_CHECK_INTERVAL = 4 * 60 * 60 * 1000;
const FIRST_RUN_UPDATE_CHECK_DELAY = 10 * 1000;
const REQUIRED_UPDATE_DOWNLOAD_TIMEOUT = 10 * 60 * 1000;

interface VersionManifest {
  minimumVersion: string;
}

interface DownloadedUpdate {
  releaseName: string;
}

let isAutoUpdateSupported = false;
let isUpdateOffered = false;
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

async function isVersionSupported(): Promise<boolean> {
  const manifest = await fetchVersionManifest();
  if (!manifest) return true;

  return compareSemver(app.getVersion(), manifest.minimumVersion) >= 0;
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

async function requireManualUpdate(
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
    try {
      await shell.openExternal(DOWNLOAD_PAGE);
    } catch (e) {
      console.error("Failed to open the download page", e);
    }
  }

  app.quit();
}

function setupAutoUpdater(): void {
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
    return;
  }

  autoUpdater.on("error", () => undefined);
  isAutoUpdateSupported = true;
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
    ) => finish({ releaseName });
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

async function requireUpdate(
  getWindow: () => BrowserWindow | null,
): Promise<void> {
  const downloadedUpdate = await Promise.race([
    downloadUpdate(),
    new Promise<null>((resolve) =>
      setTimeout(() => resolve(null), REQUIRED_UPDATE_DOWNLOAD_TIMEOUT),
    ),
  ]);
  if (!downloadedUpdate) {
    await requireManualUpdate(getWindow);
    return;
  }

  const { response } = await showMessage(getWindow, {
    type: "warning",
    title: "Update Required",
    message: `This version of RecipeSage (${app.getVersion()}) is no longer supported. A new version has been downloaded. Restart to apply the update.`,
    buttons: ["Restart Now", "Quit"],
    defaultId: 0,
    cancelId: 1,
  });

  if (response === 0) {
    autoUpdater.quitAndInstall();
  } else {
    app.quit();
  }
}

async function offerUpdate(
  getWindow: () => BrowserWindow | null,
): Promise<void> {
  const downloadedUpdate = await downloadUpdate();
  if (!downloadedUpdate || isUpdateOffered) return;
  isUpdateOffered = true;

  const { releaseName } = downloadedUpdate;
  const { response } = await showMessage(getWindow, {
    type: "info",
    title: "Update Available",
    message: releaseName
      ? `A new version of RecipeSage (${releaseName}) has been downloaded. Restart to apply the update.`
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
  if (!(await isVersionSupported())) {
    isUpdateOffered = true;
    await requireUpdate(getWindow);
    return;
  }

  offerUpdate(getWindow);
  setTimeout(() => checkForUpdates(getWindow), UPDATE_CHECK_INTERVAL);
}

export function startUpdateChecker(
  getWindow: () => BrowserWindow | null,
): void {
  setupAutoUpdater();

  const isFirstRun = process.argv.includes("--squirrel-firstrun");
  setTimeout(
    () => checkForUpdates(getWindow),
    isFirstRun ? FIRST_RUN_UPDATE_CHECK_DELAY : 0,
  );
}
