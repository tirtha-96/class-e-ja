import { create } from 'zustand';
import { isNative } from '../native/plugin';

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISSED = 'install-dismissed';

/** Set while the browser offers to install the app. */
export const useInstall = create<{ event: InstallEvent | undefined }>(() => ({ event: undefined }));

export function watchInstall(): void {
  if (isNative) return;
  window.addEventListener('beforeinstallprompt', (event) => {
    // Keep the browser's own banner away; the app asks once there is a routine to come back to.
    event.preventDefault();
    if (!localStorage.getItem(DISMISSED)) useInstall.setState({ event: event as InstallEvent });
  });
  window.addEventListener('appinstalled', () => useInstall.setState({ event: undefined }));
}

export function dismissInstall(): void {
  localStorage.setItem(DISMISSED, '1');
  useInstall.setState({ event: undefined });
}

export async function install(event: InstallEvent): Promise<void> {
  // A prompt can be shown only once.
  useInstall.setState({ event: undefined });
  await event.prompt();
  if ((await event.userChoice).outcome === 'dismissed') dismissInstall();
}
