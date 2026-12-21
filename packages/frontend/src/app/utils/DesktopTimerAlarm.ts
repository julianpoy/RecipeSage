import { getElectronAPI } from "./electron";
import type { TimerAlarmPlugin, TimerAlarmScheduleOptions } from "./TimerAlarm";

export class DesktopTimerAlarm implements TimerAlarmPlugin {
  async isAvailable() {
    return { available: !!getElectronAPI() };
  }

  async requestPermission() {
    return { granted: !!getElectronAPI() };
  }

  async schedule(options: TimerAlarmScheduleOptions) {
    const electronAPI = getElectronAPI();
    if (!electronAPI) throw new Error("Timer alarms need the desktop app");

    await electronAPI.scheduleTimerAlarm({
      id: options.id,
      endsAt: options.endsAt,
      title: options.title,
      body: options.body,
      sound: options.sound,
    });
  }

  async cancel({ id }: { id: number }) {
    await getElectronAPI()?.cancelTimerAlarm(id);
  }
}
