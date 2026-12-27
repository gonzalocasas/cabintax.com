interface Turnstile {
  render(element: HTMLElement, options: {
    sitekey: string;
    action: string;
    size: 'flexible';
    appearance: 'interaction-only';
    callback: (token: string) => void;
    'error-callback': () => void;
    'expired-callback': () => void;
    'timeout-callback': () => void;
  }): string;
  remove(id: string): void;
}
declare global {
  interface Window { turnstile?: Turnstile }
}

// Load the challenge only when a passenger actually submits the report.
export async function verifyPassenger(siteKey: string) {
  const container = document.querySelector<HTMLElement>('#challenge')!;
  const timeout = AbortSignal.timeout(120000);
  if (!window.turnstile) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Challenge could not load'));
      timeout.addEventListener('abort', () => reject(timeout.reason), { once: true });
      document.head.append(script);
    });
  }
  const widget = window.turnstile!;
  let id: string | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const failed = () => reject(new Error('Challenge could not complete'));
      timeout.addEventListener('abort', failed, { once: true });
      id = widget.render(container, {
        sitekey: siteKey,
        action: 'report',
        size: 'flexible',
        appearance: 'interaction-only',
        callback: resolve,
        'error-callback': failed,
        'expired-callback': failed,
        'timeout-callback': failed,
      });
    });
  } finally {
    if (id) widget.remove(id);
  }
}
