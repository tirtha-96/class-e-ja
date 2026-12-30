import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const bridge = readFileSync(
  'node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js',
  'utf8',
);

/** Makes the page believe it runs in the Android app, with a plugin that answers from `status`. */
export async function pretendAndroid(page: Page, manufacturer = 'google') {
  const methods = (names: string[]) => names.map((name) => ({ name, rtype: 'promise' }));
  const headers = [
    {
      name: 'ClassEJaNative',
      methods: [
        ...methods([
          'setSnapshot',
          'getStatus',
          'requestNotifications',
          'openExactAlarmSettings',
          'openChannelSettings',
          'openBackgroundSettings',
          'openAppSettings',
          'requestUnrestricted',
          'sendTest',
          'addWidget',
          'setWindowColors',
          'clearMissed',
          'checkUpdate',
          'installUpdate',
          'saveToDownloads',
        ]),
        { name: 'addListener' },
        { name: 'removeListener' },
      ],
    },
    { name: 'SystemBars', methods: methods(['setStyle']) },
    {
      name: 'App',
      methods: [...methods(['getLaunchUrl', 'minimizeApp']), { name: 'addListener' }],
    },
  ];
  await page.addInitScript(
    ({ headers: list, maker }) => {
      interface Call {
        callbackId: string;
        pluginId: string;
        methodName: string;
        options: unknown;
      }
      const status = {
        notifications: false,
        exactAlarms: false,
        batteryUnrestricted: false,
        silenced: false,
        hasWidget: false,
        missed: 0,
        testShownAt: 0,
        autostart: null as boolean | null,
        manufacturer: maker,
      };
      const calls: Call[] = [];
      const notes = '## নতুন যা আছে\n- দ্রুত\n## What is new\n- Faster reminders\n## For GitHub';
      Object.assign(window, {
        nativeStatus: status,
        nativeCalls: calls,
        Capacitor: { PluginHeaders: list },
        androidBridge: {
          postMessage(json: string) {
            const call = JSON.parse(json) as Call;
            calls.push(call);
            // Pretends the user agrees each time.
            if (call.methodName === 'requestNotifications') status.notifications = true;
            if (call.methodName === 'clearMissed') status.missed = 0;
            const data = /getStatus|requestNotifications|clearMissed/.test(call.methodName)
              ? { ...status }
              : call.methodName === 'checkUpdate'
                ? { current: '1.1.0', latest: '1.2.0', available: true, notes }
                : { asked: true, needsPermission: false, saved: true };
            if (call.methodName === 'addListener') return;
            if (call.methodName === 'requestUnrestricted') {
              // Android asks on its own screen. The app hears the answer when it is back in front.
              status.batteryUnrestricted = true;
              const listener = calls.find(
                ({ methodName, options }) =>
                  methodName === 'addListener' &&
                  (options as { eventName: string }).eventName === 'statusChanged',
              );
              setTimeout(() =>
                (
                  window as unknown as { Capacitor: { fromNative: (r: object) => void } }
                ).Capacitor.fromNative({
                  ...listener,
                  success: true,
                  save: true,
                  data: { ...status },
                }),
              );
            }
            setTimeout(() =>
              (
                window as unknown as { Capacitor: { fromNative: (r: object) => void } }
              ).Capacitor.fromNative({ ...call, success: true, save: false, data }),
            );
          },
        },
      });
    },
    { headers, maker: manufacturer },
  );
  await page.addInitScript(bridge);
}

/** The calls the app made to a native method, with their options. */
export async function nativeCalls(page: Page, method: string): Promise<unknown[]> {
  return page.evaluate(
    (name) =>
      (window as unknown as { nativeCalls: { methodName: string; options: unknown }[] }).nativeCalls
        .filter((call) => call.methodName === name)
        .map((call) => call.options),
    method,
  );
}
