import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface NativeStatus {
  notifications: boolean;
  exactAlarms: boolean;
  batteryUnrestricted: boolean;
  /** The user made a channel silent, which also stops pop-ups. */
  silenced: boolean;
  hasWidget: boolean;
  /** Reminders that came late or never since the user last looked. */
  missed: number;
  /** When the last test notification went out through the alarm, in epoch milliseconds. */
  testShownAt: number;
  /** Xiaomi's autostart switch; null on other phones or when it cannot be read. */
  autostart: boolean | null;
  /** Lowercase, like "xiaomi". */
  manufacturer: string;
}

export interface ClassEJaNativePlugin {
  /** Replaces the stored schedule. Without a snapshot, every alarm is removed. */
  setSnapshot(options: { snapshot?: string }): Promise<void>;
  getStatus(): Promise<NativeStatus>;
  requestNotifications(): Promise<NativeStatus>;
  openExactAlarmSettings(): Promise<void>;
  /** Android's own question whether the app may keep running in the background. */
  requestUnrestricted(): Promise<void>;
  openChannelSettings(): Promise<void>;
  /** The phone maker's "autostart" screen, or the app details where there is none. */
  openBackgroundSettings(): Promise<void>;
  /** Arrives after 10 seconds, through the same path as a real reminder. */
  sendTest(options: { alarm: boolean; title: string; body: string }): Promise<void>;
  setWindowColors(options: { top: string; bottom: string }): Promise<void>;
  /** `asked` is false when the home screen cannot add widgets for apps. */
  addWidget(): Promise<{ asked: boolean }>;
  clearMissed(): Promise<NativeStatus>;
  checkUpdate(): Promise<{ current: string; latest: string; available: boolean; notes: string }>;
  /** Downloads the newest release and opens Android's installer. */
  installUpdate(): Promise<{ needsPermission: boolean }>;
  /** False on Android 9 and older. */
  saveToDownloads(options: { name: string; text: string }): Promise<{ saved: boolean }>;
  addListener(
    event: 'statusChanged',
    listener: (status: NativeStatus) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    event: 'updateProgress',
    listener: (progress: { percent: number }) => void,
  ): Promise<PluginListenerHandle>;
}

export const isNative = Capacitor.isNativePlatform();

export const ClassEJaNative = registerPlugin<ClassEJaNativePlugin>('ClassEJaNative');
