import { autoUpdater, type BrowserWindow } from "electron";
import { closeAllWindows } from "./closeAllWindows";
import { downloadUpdate } from "./downloadUpdate";
import { showMessage } from "./showMessage";
import { translate } from "./translate";

const UPDATE_CHECK_INTERVAL = 4 * 60 * 60 * 1000;

export function startUpdateChecker(
  getWindow: () => BrowserWindow | null,
): () => void {
  let isUpdateOffered = false;
  let isStopped = false;

  const offerUpdate = async () => {
    const downloadedUpdate = await downloadUpdate();
    if (!downloadedUpdate || isUpdateOffered || isStopped) return;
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
  };

  offerUpdate();
  const interval = setInterval(offerUpdate, UPDATE_CHECK_INTERVAL);

  return () => {
    isStopped = true;
    clearInterval(interval);
  };
}
