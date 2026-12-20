interface Turnstile {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      appearance: 'interaction-only';
      callback: (token: string) => void;
      'error-callback': () => void;
      'timeout-callback': () => void;
    },
  ) => string;
  remove: (id: string) => void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SITE_KEY: string | undefined = import.meta.env.VITE_TURNSTILE_SITE_KEY;
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let script: Promise<Turnstile | undefined> | undefined;

function loadScript(): Promise<Turnstile | undefined> {
  script ??= new Promise((resolve) => {
    const element = document.createElement('script');
    element.src = SCRIPT;
    element.onload = () => resolve(window.turnstile);
    element.onerror = () => {
      // Try again with the next scan instead of failing until the page is reloaded.
      script = undefined;
      element.remove();
      resolve(undefined);
    };
    document.head.append(element);
  });
  return script;
}

/**
 * Proves to the server that this is a real browser. Loaded only when a scan is sent. It stays
 * invisible unless Cloudflare wants a tap. Returns undefined when it fails; the server decides.
 */
export async function turnstileToken(): Promise<string | undefined> {
  if (!SITE_KEY) return undefined;
  const turnstile = await loadScript();
  if (!turnstile) return undefined;
  const container = document.createElement('div');
  container.className = 'fixed inset-x-0 bottom-24 z-30 flex justify-center';
  document.body.append(container);
  let widget: string | undefined;
  try {
    return await new Promise<string | undefined>((resolve) => {
      const fail = () => resolve(undefined);
      widget = turnstile.render(container, {
        sitekey: SITE_KEY,
        appearance: 'interaction-only',
        callback: resolve,
        'error-callback': fail,
        'timeout-callback': fail,
      });
    });
  } finally {
    if (widget) turnstile.remove(widget);
    container.remove();
  }
}
