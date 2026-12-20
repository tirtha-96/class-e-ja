import { isNative } from './plugin';

/** Android behavior that a browser already has: the back button. */
export function startNativeApp(): void {
  if (!isNative) return;
  void import('@capacitor/app').then(({ App }) => {
    void App.addListener('backButton', () => {
      // React Router counts its own history entries in `idx`.
      const { idx } = (window.history.state ?? {}) as { idx?: number };
      if (idx) window.history.back();
      else void App.minimizeApp();
    });
  });
}
