import { contextBridge, ipcRenderer } from "electron";
import type { DesktopNotification } from "./DesktopNotification";
import type { ScheduledTimerAlarm } from "./ScheduledTimerAlarm";

const UNHANDLED_MESSAGE_LIFETIME = 60 * 1000;

function createMessageChannel(channelName: string) {
  const callbacks = new Set<(message: string) => boolean>();
  const unhandledCallbacks = new Set<() => void>();
  let unhandledMessage: { message: string; receivedAt: number } | null = null;

  const getUnhandledMessage = () => {
    if (!unhandledMessage) return null;
    const { message, receivedAt } = unhandledMessage;
    return Date.now() - receivedAt < UNHANDLED_MESSAGE_LIFETIME
      ? message
      : null;
  };

  ipcRenderer.on(channelName, (_event, message: string) => {
    const isHandled = [...callbacks].some((callback) => callback(message));
    unhandledMessage = isHandled ? null : { message, receivedAt: Date.now() };
    if (!isHandled) unhandledCallbacks.forEach((callback) => callback());
  });

  return {
    subscribe: (callback: (message: string) => boolean) => {
      callbacks.add(callback);

      const message = getUnhandledMessage();
      if (message !== null && callback(message)) unhandledMessage = null;

      return () => {
        callbacks.delete(callback);
      };
    },
    subscribeToUnhandled: (callback: () => void) => {
      unhandledCallbacks.add(callback);

      if (getUnhandledMessage() !== null) callback();

      return () => {
        unhandledCallbacks.delete(callback);
      };
    },
  };
}

const authCodeChannel = createMessageChannel("auth-code");
const notificationClickChannel = createMessageChannel("notification-click");

contextBridge.exposeInMainWorld("electronAPI", {
  isDesktop: true,
  setLanguage: (language: string) =>
    ipcRenderer.invoke("set-language", language),
  onAuthCode: authCodeChannel.subscribe,
  onUnhandledAuthCode: authCodeChannel.subscribeToUnhandled,
  fetchVersionManifest: () => ipcRenderer.invoke("fetch-version-manifest"),
  fetchLatestLinuxVersion: () =>
    ipcRenderer.invoke("fetch-latest-linux-version"),
  showUpdateRequiredMessage: () =>
    ipcRenderer.invoke("show-update-required-message"),
  writeCachedImageFile: (cachePath: string, data: Uint8Array) =>
    ipcRenderer.invoke("image-cache-write", cachePath, data),
  deleteCachedImageFile: (cachePath: string) =>
    ipcRenderer.invoke("image-cache-delete", cachePath),
  showNotification: (notification: DesktopNotification) =>
    ipcRenderer.invoke("show-notification", notification),
  scheduleTimerAlarm: (alarm: ScheduledTimerAlarm) =>
    ipcRenderer.invoke("timer-alarm-schedule", alarm),
  cancelTimerAlarm: (id: number) =>
    ipcRenderer.invoke("timer-alarm-cancel", id),
  getRingingTimerAlarms: () => ipcRenderer.invoke("timer-alarm-get-ringing"),
  onTimerAlarmRing: (
    callback: (ringingAlarm: { id: number; sound: string }) => void,
  ) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      ringingAlarm: { id: number; sound: string },
    ) => callback(ringingAlarm);
    ipcRenderer.on("timer-alarm-ring", listener);
    return () => {
      ipcRenderer.off("timer-alarm-ring", listener);
    };
  },
  onTimerAlarmStop: (callback: (id: number) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, id: number) =>
      callback(id);
    ipcRenderer.on("timer-alarm-stop", listener);
    return () => {
      ipcRenderer.off("timer-alarm-stop", listener);
    };
  },
  onNotificationClick: (callback: (route: string) => void) =>
    notificationClickChannel.subscribe((route) => {
      callback(route);
      return true;
    }),
});
