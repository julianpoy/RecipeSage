import {
  BrowserWindow,
  dialog,
  ipcMain,
  Notification,
  powerMonitor,
  powerSaveBlocker,
  type MessageBoxSyncOptions,
  type WebContents,
} from "electron";
import type { ScheduledTimerAlarm } from "./ScheduledTimerAlarm";
import { translate } from "./translate";

const CHECK_INTERVAL_MS = 1000;

interface TimerAlarmWindowAccess {
  getSoundWindow: () => BrowserWindow;
  showAppWindow: () => void;
}

const pendingAlarms = new Map<number, ScheduledTimerAlarm>();
const ringingAlarms = new Map<number, ScheduledTimerAlarm>();
const alarmNotifications = new Map<number, Notification>();

let windowAccess: TimerAlarmWindowAccess | null = null;
let soundWebContents: WebContents | null = null;
let checkInterval: ReturnType<typeof setInterval> | null = null;
let powerSaveBlockerId: number | null = null;
let isStopConfirmed = false;

function isScheduledTimerAlarm(value: unknown): value is ScheduledTimerAlarm {
  if (typeof value !== "object" || value === null) return false;
  return (
    "id" in value &&
    typeof value.id === "number" &&
    "endsAt" in value &&
    typeof value.endsAt === "number" &&
    "title" in value &&
    typeof value.title === "string" &&
    "body" in value &&
    typeof value.body === "string" &&
    "sound" in value &&
    typeof value.sound === "string" &&
    /^timer_alarm[a-z_]*$/.test(value.sound)
  );
}

function updateRunningState(): void {
  const isRunning = pendingAlarms.size > 0;

  if (isRunning && !checkInterval) {
    checkInterval = setInterval(ringDueAlarms, CHECK_INTERVAL_MS);
  } else if (!isRunning && checkInterval) {
    clearInterval(checkInterval);
    checkInterval = null;
  }

  if (isRunning && powerSaveBlockerId === null) {
    powerSaveBlockerId = powerSaveBlocker.start("prevent-app-suspension");
  } else if (!isRunning && powerSaveBlockerId !== null) {
    powerSaveBlocker.stop(powerSaveBlockerId);
    powerSaveBlockerId = null;
  }
}

function setSoundWebContents(webContents: WebContents): void {
  soundWebContents = webContents;
  webContents.once("destroyed", () => {
    if (soundWebContents === webContents) soundWebContents = null;
  });
}

function getSoundWebContents(): WebContents | null {
  if (!soundWebContents || soundWebContents.isDestroyed()) {
    if (!windowAccess) return null;
    setSoundWebContents(windowAccess.getSoundWindow().webContents);
  }
  if (soundWebContents?.isCrashed()) soundWebContents.reload();
  return soundWebContents;
}

function sendToAllWindows(channel: string, ...args: unknown[]): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.webContents.isDestroyed()) {
      window.webContents.send(channel, ...args);
    }
  }
}

function showAlarmNotification(alarm: ScheduledTimerAlarm): void {
  if (!Notification.isSupported()) return;

  const notification = new Notification({
    title: alarm.title,
    body: alarm.body,
    urgency: "critical",
    timeoutType: "never",
  });
  notification.on("click", () => {
    stopRinging(alarm.id);
    windowAccess?.showAppWindow();
  });
  alarmNotifications.set(alarm.id, notification);
  notification.show();
}

function ring(alarm: ScheduledTimerAlarm): void {
  ringingAlarms.set(alarm.id, alarm);
  showAlarmNotification(alarm);
  getSoundWebContents()?.send("timer-alarm-ring", {
    id: alarm.id,
    sound: alarm.sound,
  });
}

function ringDueAlarms(): void {
  const dueAlarms = [...pendingAlarms.values()].filter(
    (alarm) => alarm.endsAt <= Date.now(),
  );
  if (!dueAlarms.length) return;

  for (const alarm of dueAlarms) {
    pendingAlarms.delete(alarm.id);
    ring(alarm);
  }
  updateRunningState();
}

function stopRinging(id: number): void {
  if (!ringingAlarms.delete(id)) return;

  alarmNotifications.get(id)?.close();
  alarmNotifications.delete(id);
  sendToAllWindows("timer-alarm-stop", id);
}

function schedule(alarm: ScheduledTimerAlarm): void {
  stopRinging(alarm.id);
  pendingAlarms.set(alarm.id, alarm);
  isStopConfirmed = false;
  updateRunningState();
  ringDueAlarms();
}

function cancel(id: number): void {
  stopRinging(id);
  pendingAlarms.delete(id);
  updateRunningState();
}

function getRingingAlarmsFor(webContents: WebContents) {
  if (!soundWebContents || soundWebContents.isDestroyed()) {
    setSoundWebContents(webContents);
  }
  if (soundWebContents !== webContents) return [];

  return [...ringingAlarms.values()].map((alarm) => ({
    id: alarm.id,
    sound: alarm.sound,
  }));
}

function confirmStop(window?: BrowserWindow): boolean {
  if (!pendingAlarms.size || isStopConfirmed) return true;

  const options: MessageBoxSyncOptions = {
    type: "question",
    title: translate("desktop.timerRunning.title"),
    message: translate("desktop.timerRunning.message"),
    buttons: [
      translate("desktop.timerRunning.keepOpen"),
      translate("desktop.timerRunning.close"),
    ],
    defaultId: 0,
    cancelId: 0,
  };
  const response = window
    ? dialog.showMessageBoxSync(window, options)
    : dialog.showMessageBoxSync(options);

  isStopConfirmed = response === 1;
  return isStopConfirmed;
}

function setup(access: TimerAlarmWindowAccess): void {
  windowAccess = access;

  ipcMain.handle("timer-alarm-schedule", (_event, alarm: unknown) => {
    if (!isScheduledTimerAlarm(alarm)) throw new Error("Invalid timer alarm");
    schedule(alarm);
  });

  ipcMain.handle("timer-alarm-cancel", (_event, id: unknown) => {
    if (typeof id === "number") cancel(id);
  });

  ipcMain.handle("timer-alarm-get-ringing", (event) =>
    getRingingAlarmsFor(event.sender),
  );

  powerMonitor.on("resume", ringDueAlarms);
  powerMonitor.on("unlock-screen", ringDueAlarms);
}

export const timerAlarms = {
  setup,
  confirmStop,
};
