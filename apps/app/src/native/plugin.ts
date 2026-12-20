import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface NativeStatus {
  notifications: boolean;
  exactAlarms: boolean;
  batteryUnrestricted: boolean;
  /** Lowercase, like "xiaomi". */
  manufacturer: string;
}

export interface ClassEJaNativePlugin {
  /** Replaces the stored schedule. Without a snapshot, every alarm is removed. */
  setSnapshot(options: { snapshot?: string }): Promise<void>;
  getStatus(): Promise<NativeStatus>;
  requestNotifications(): Promise<NativeStatus>;
  openExactAlarmSettings(): Promise<void>;
  openAppSettings(): Promise<void>;
  addListener(
    event: 'statusChanged',
    listener: (status: NativeStatus) => void,
  ): Promise<PluginListenerHandle>;
}

export const isNative = Capacitor.isNativePlatform();

export const ClassEJaNative = registerPlugin<ClassEJaNativePlugin>('ClassEJaNative');
