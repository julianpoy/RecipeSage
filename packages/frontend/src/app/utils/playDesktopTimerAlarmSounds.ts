import * as Sentry from "@sentry/browser";
import { createTimerAudio } from "./createTimerAudio";
import type { ElectronAPI, RingingTimerAlarm } from "./electron";

export const playDesktopTimerAlarmSounds = (electronAPI: ElectronAPI) => {
  const ringingSounds = new Map<number, HTMLAudioElement>();

  const ring = (alarm: RingingTimerAlarm) => {
    if (ringingSounds.has(alarm.id)) return;

    const audio = createTimerAudio(alarm.sound);
    audio.loop = true;
    ringingSounds.set(alarm.id, audio);
    audio.play().catch((e) => {
      if (ringingSounds.get(alarm.id) === audio) Sentry.captureException(e);
    });
  };

  electronAPI.onTimerAlarmRing(ring);
  electronAPI.onTimerAlarmStop((id) => {
    ringingSounds.get(id)?.pause();
    ringingSounds.delete(id);
  });

  electronAPI
    .getRingingTimerAlarms()
    .then((alarms) => alarms.forEach(ring))
    .catch((e) => Sentry.captureException(e));
};
