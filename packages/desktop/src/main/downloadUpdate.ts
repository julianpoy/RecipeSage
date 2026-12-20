import { autoUpdater, type Event } from "electron";
import { setupAutoUpdater } from "./setupAutoUpdater";

const VERSION_PATTERN = /\d+\.\d+\.\d+.*$/;
const FIRST_RUN_UPDATE_CHECK_DELAY = 10 * 1000;

interface DownloadedUpdate {
  version: string | null;
}

let firstRunDelay: Promise<void> | null = null;
let updateDownload: Promise<DownloadedUpdate | null> | null = null;

function waitForFirstRunDelay(): Promise<void> {
  if (!process.argv.includes("--squirrel-firstrun")) return Promise.resolve();

  firstRunDelay ??= new Promise((resolve) =>
    setTimeout(resolve, FIRST_RUN_UPDATE_CHECK_DELAY),
  );
  return firstRunDelay;
}

async function findAndDownloadUpdate(): Promise<DownloadedUpdate | null> {
  await waitForFirstRunDelay();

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

export function downloadUpdate(): Promise<DownloadedUpdate | null> {
  if (!setupAutoUpdater()) return Promise.resolve(null);

  updateDownload ??= findAndDownloadUpdate().then((downloadedUpdate) => {
    if (!downloadedUpdate) updateDownload = null;
    return downloadedUpdate;
  });

  return updateDownload;
}
