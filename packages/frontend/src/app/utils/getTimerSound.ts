import { TimerSoundOptions } from "@recipesage/util/shared";
import { timerSounds } from "./timerSounds";

export const getTimerSound = (timerSound: TimerSoundOptions) =>
  timerSounds[timerSound] ?? timerSounds[TimerSoundOptions.Marimba];
