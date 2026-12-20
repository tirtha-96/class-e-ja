import { isNative } from '../native/plugin';

/**
 * Where share links point. The website uses its own address. The Android app needs
 * `VITE_APP_ORIGIN` at build time; without it, only QR codes and files are offered.
 */
export const shareOrigin: string | undefined =
  import.meta.env.VITE_APP_ORIGIN || (isNative ? undefined : window.location.origin);

/** Saves a text file: a download on the web, the share sheet on Android. */
export async function saveFile(name: string, text: string): Promise<void> {
  if (isNative) {
    const [{ Directory, Encoding, Filesystem }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'),
      import('@capacitor/share'),
    ]);
    const { uri } = await Filesystem.writeFile({
      path: name,
      data: text,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({ files: [uri] }).catch(ignoreCancel);
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Opens the share sheet. Returns false where there is none, so the caller can copy instead. */
export async function shareText(title: string, url: string): Promise<boolean> {
  if (isNative) {
    const { Share } = await import('@capacitor/share');
    await Share.share({ title, url }).catch(ignoreCancel);
    return true;
  }
  if (typeof navigator.share !== 'function') return false;
  await navigator.share({ title, url }).catch(ignoreCancel);
  return true;
}

/** Closing the share sheet is reported as an error, but it is a normal choice. */
function ignoreCancel(error: unknown): void {
  if (error instanceof Error && /abort|cancel/i.test(`${error.name} ${error.message}`)) return;
  throw error;
}
