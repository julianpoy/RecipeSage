import { app, BrowserWindow, type Event } from "electron";
import { timerAlarms } from "./timerAlarms";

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

export async function closeAllWindows(): Promise<boolean> {
  if (!timerAlarms.confirmStop(BrowserWindow.getFocusedWindow() ?? undefined)) {
    return false;
  }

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
