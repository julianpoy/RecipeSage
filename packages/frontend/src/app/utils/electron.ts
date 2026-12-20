export interface DesktopNotification {
  title: string;
  body: string;
  tag: string;
  route?: string;
}

export interface ScheduledTimerAlarm {
  id: number;
  endsAt: number;
  title: string;
  body: string;
  sound: string;
}

export interface RingingTimerAlarm {
  id: number;
  sound: string;
}

export interface ElectronAPI {
  isDesktop: true;
  setLanguage: (language: string) => Promise<void>;
  onAuthCode: (callback: (code: string) => boolean) => () => void;
  onUnhandledAuthCode: (callback: () => void) => () => void;
  fetchVersionManifest: () => Promise<unknown>;
  fetchLatestLinuxVersion: () => Promise<string | null>;
  showUpdateRequiredMessage: () => Promise<void>;
  writeCachedImageFile: (cachePath: string, data: Uint8Array) => Promise<void>;
  deleteCachedImageFile: (cachePath: string) => Promise<void>;
  showNotification: (notification: DesktopNotification) => Promise<void>;
  scheduleTimerAlarm: (alarm: ScheduledTimerAlarm) => Promise<void>;
  cancelTimerAlarm: (id: number) => Promise<void>;
  getRingingTimerAlarms: () => Promise<RingingTimerAlarm[]>;
  onTimerAlarmRing: (
    callback: (alarm: RingingTimerAlarm) => void,
  ) => () => void;
  onTimerAlarmStop: (callback: (id: number) => void) => () => void;
  onNotificationClick: (callback: (route: string) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

export const getElectronAPI = (): ElectronAPI | undefined => {
  if (typeof window !== "undefined" && window.electronAPI?.isDesktop) {
    return window.electronAPI;
  }
  return undefined;
};

export const getIsElectron = (): boolean => !!getElectronAPI();
