import { createBackup } from '@class-e-ja/core';
import { create } from 'zustand';
import { getData } from '../data/store';
import { ClassEJaNative, isNative } from './plugin';

type UpdateState =
  | { step: 'idle' | 'checking' | 'none' | 'error' | 'permission' }
  | { step: 'available'; latest: string; notes: string }
  | { step: 'downloading'; latest: string; notes: string; percent: number };

export const useUpdate = create<UpdateState & { current: string | undefined }>(() => ({
  step: 'idle',
  current: undefined,
}));

/** What is new, from below that heading. The rest of a release page is for people on GitHub. */
export function notesFor(notes: string, heading: string): string {
  const [, text = ''] =
    new RegExp(`^## ${heading}$([^]*?)(?=^## |(?![^]))`, 'm').exec(notes.replaceAll('\r', '')) ??
    [];
  return text.trim().replace(/^[-*] /gm, '• ');
}

const CHECKED = 'update-checked';
const DAY = 24 * 60 * 60 * 1000;

export async function checkForUpdate(): Promise<void> {
  if (!isNative) return;
  useUpdate.setState({ step: 'checking' });
  try {
    const result = await ClassEJaNative.checkUpdate();
    localStorage.setItem(CHECKED, String(Date.now()));
    useUpdate.setState(
      result.available
        ? { step: 'available', latest: result.latest, notes: result.notes, current: result.current }
        : { step: 'none', current: result.current },
    );
  } catch {
    useUpdate.setState({ step: 'error' });
  }
}

/** Looks for a new version once a day, quietly. */
export function startUpdateChecks(): void {
  if (!isNative) return;
  const last = Number(localStorage.getItem(CHECKED) ?? 0);
  if (Date.now() - last > DAY) void checkForUpdate().then(quietIfNothing);
}

/** A failed or empty automatic check must not leave a message on the update screen. */
function quietIfNothing(): void {
  const { step } = useUpdate.getState();
  if (step === 'error' || step === 'none') useUpdate.setState({ step: 'idle' });
}

/**
 * Saves a backup in Downloads, then downloads and opens the installer. Android keeps the app's data
 * on an update; the backup is for the worst case, and it also survives an uninstall.
 */
export async function installUpdate(): Promise<void> {
  const state = useUpdate.getState();
  if (state.step !== 'available' && state.step !== 'permission') return;
  const { latest = '', notes = '' } = state as { latest?: string; notes?: string };
  const now = new Date();
  await ClassEJaNative.saveToDownloads({
    name: `class-e-ja-backup-${now.toISOString().slice(0, 10)}.json`,
    text: createBackup(getData(), now),
  }).catch(() => undefined);
  useUpdate.setState({ step: 'downloading', latest, notes, percent: 0 });
  const listener = await ClassEJaNative.addListener('updateProgress', ({ percent }) => {
    useUpdate.setState({ step: 'downloading', latest, notes, percent });
  });
  try {
    const { needsPermission } = await ClassEJaNative.installUpdate();
    // Android opens its own screens; the app stays ready to try again when the user comes back.
    useUpdate.setState(
      needsPermission ? { step: 'permission' } : { step: 'available', latest, notes },
    );
    if (needsPermission) useUpdate.setState({ step: 'available', latest, notes });
  } catch {
    useUpdate.setState({ step: 'error' });
  } finally {
    void listener.remove();
  }
}
