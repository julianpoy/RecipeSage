import { TimerSoundOptions } from "@recipesage/util/shared";

interface TimerSound {
  fileName: string;
  labelKey: string;
  channelNameKey: string;
}

export const timerSounds: Record<TimerSoundOptions, TimerSound> = {
  [TimerSoundOptions.Marimba]: {
    fileName: "timer_alarm_marimba",
    labelKey: "pages.settings.timerSound.marimba",
    channelNameKey: "services.timer.channelName.marimba",
  },
  [TimerSoundOptions.Osmium]: {
    fileName: "timer_alarm_osmium",
    labelKey: "pages.settings.timerSound.osmium",
    channelNameKey: "services.timer.channelName.osmium",
  },
  [TimerSoundOptions.Oxygen]: {
    fileName: "timer_alarm_oxygen",
    labelKey: "pages.settings.timerSound.oxygen",
    channelNameKey: "services.timer.channelName.oxygen",
  },
  [TimerSoundOptions.Carbon]: {
    fileName: "timer_alarm_carbon",
    labelKey: "pages.settings.timerSound.carbon",
    channelNameKey: "services.timer.channelName.carbon",
  },
  [TimerSoundOptions.Nudge]: {
    fileName: "timer_alarm_nudge",
    labelKey: "pages.settings.timerSound.nudge",
    channelNameKey: "services.timer.channelName.nudge",
  },
  [TimerSoundOptions.Rise]: {
    fileName: "timer_alarm_rise",
    labelKey: "pages.settings.timerSound.rise",
    channelNameKey: "services.timer.channelName.rise",
  },
  [TimerSoundOptions.Drip]: {
    fileName: "timer_alarm_drip",
    labelKey: "pages.settings.timerSound.drip",
    channelNameKey: "services.timer.channelName.drip",
  },
};
