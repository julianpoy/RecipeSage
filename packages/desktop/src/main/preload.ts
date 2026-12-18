import { contextBridge, ipcRenderer } from "electron";
import type { DesktopNotification } from "./DesktopNotification";

const UNHANDLED_MESSAGE_LIFETIME = 60 * 1000;

function createMessageChannel(channelName: string) {
  const callbacks = new Set<(message: string) => boolean>();
  let unhandledMessage: { message: string; receivedAt: number } | null = null;

  ipcRenderer.on(channelName, (_event, message: string) => {
    const isHandled = [...callbacks].some((callback) => callback(message));
    unhandledMessage = isHandled ? null : { message, receivedAt: Date.now() };
  });

  return (callback: (message: string) => boolean) => {
    callbacks.add(callback);

    if (
      unhandledMessage &&
      Date.now() - unhandledMessage.receivedAt < UNHANDLED_MESSAGE_LIFETIME &&
      callback(unhandledMessage.message)
    ) {
      unhandledMessage = null;
    }

    return () => {
      callbacks.delete(callback);
    };
  };
}

contextBridge.exposeInMainWorld("electronAPI", {
  isDesktop: true,
  onAuthCode: createMessageChannel("auth-code"),
  writeCachedImageFile: (cachePath: string, data: Uint8Array) =>
    ipcRenderer.invoke("image-cache-write", cachePath, data),
  deleteCachedImageFile: (cachePath: string) =>
    ipcRenderer.invoke("image-cache-delete", cachePath),
  showNotification: (notification: DesktopNotification) =>
    ipcRenderer.invoke("show-notification", notification),
  onNotificationClick: (callback: (route: string) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, route: string) =>
      callback(route);
    ipcRenderer.on("notification-click", listener);
    return () => {
      ipcRenderer.removeListener("notification-click", listener);
    };
  },
});
