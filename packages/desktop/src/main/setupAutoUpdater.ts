import { autoUpdater } from "electron";

const UPDATE_FEED_BASE = "https://static.recipesage.com/desktop/prod";

let isAutoUpdateSupported: boolean | null = null;

export function setupAutoUpdater(): boolean {
  if (isAutoUpdateSupported !== null) return isAutoUpdateSupported;

  const onSetupError = () => {
    isAutoUpdateSupported = false;
  };

  isAutoUpdateSupported = true;
  autoUpdater.on("error", () => undefined);
  autoUpdater.on("error", onSetupError);

  if (process.platform === "darwin") {
    autoUpdater.setFeedURL({
      url: `${UPDATE_FEED_BASE}/darwin/${process.arch}/RELEASES.json`,
      serverType: "json",
    });
  } else if (process.platform === "win32") {
    autoUpdater.setFeedURL({
      url: `${UPDATE_FEED_BASE}/win32/x64`,
    });
  } else {
    isAutoUpdateSupported = false;
  }

  autoUpdater.off("error", onSetupError);
  return isAutoUpdateSupported;
}
