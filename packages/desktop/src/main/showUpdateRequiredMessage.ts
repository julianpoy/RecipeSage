import { app, autoUpdater, type BrowserWindow } from "electron";
import { closeAllWindows } from "./closeAllWindows";
import { downloadUpdate } from "./downloadUpdate";
import { openInBrowser } from "./openInBrowser";
import { setupAutoUpdater } from "./setupAutoUpdater";
import { showMessage } from "./showMessage";
import { translate } from "./translate";

const DOWNLOAD_PAGE = "https://recipesage.com/download";

let isMessageShown = false;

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

export async function showUpdateRequiredMessage(
  getWindow: () => BrowserWindow | null,
  createWindow: () => BrowserWindow,
): Promise<void> {
  if (isMessageShown) return;
  isMessageShown = true;

  if (!setupAutoUpdater()) {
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
