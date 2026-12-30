import { isNative } from './plugin';

/** Opens a share link that Android handed to the app instead of the browser. */
function openLink(url: string | undefined): void {
  if (!url) return;
  const { pathname, hash } = new URL(url);
  if (pathname === '/i' && hash) window.location.assign(`/i${hash}`);
}

/** Android behavior that a browser already has: the back button and opening links. */
export function startNativeApp(): void {
  if (!isNative) return;
  void import('@capacitor/app').then(({ App }) => {
    void App.addListener('backButton', () => {
      // An open sheet goes first. Without this, the page behind it would change.
      const sheet = document.querySelector('dialog[open]');
      if (sheet) {
        sheet.dispatchEvent(new Event('cancel', { cancelable: true }));
        return;
      }
      // React Router counts its own history entries in `idx`.
      const { idx } = (window.history.state ?? {}) as { idx?: number };
      if (idx) window.history.back();
      else void App.minimizeApp();
    });
    void App.addListener('appUrlOpen', ({ url }) => openLink(url));
    // The launch link is only for the first page load, not for every reload after it.
    if (!sessionStorage.getItem('launched')) {
      sessionStorage.setItem('launched', '1');
      void App.getLaunchUrl().then((launch) => openLink(launch?.url));
    }
  });
}
