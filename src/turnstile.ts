/** Cloudflare Turnstile, the "are you a person" check Supabase asks for at sign-in. Off when there is no site key. */
export const siteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || '';

interface Turnstile {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
}
declare global { interface Window { turnstile?: Turnstile } }

let script: Promise<Turnstile> | null = null;
function load(): Promise<Turnstile> {
  return (script ??= new Promise((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    tag.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('no turnstile')));
    tag.onerror = () => { tag.remove(); script = null; reject(new Error('blocked')); };
    document.head.append(tag);
  }));
}

/** Draws the check in `el`. A token works once, so draw it again after using one. Returns a cleanup. */
export function showCaptcha(el: HTMLElement, onToken: (token: string) => void, onFail: () => void): () => void {
  let id = '';
  let gone = false;
  load().then((t) => {
    if (gone) return;
    id = t.render(el, {
      sitekey: siteKey, theme: 'auto', size: 'flexible',
      callback: onToken, 'expired-callback': () => onToken(''), 'error-callback': onFail,
    });
  }, () => { if (!gone) onFail(); });
  return () => {
    gone = true;
    if (id) window.turnstile?.remove(id);
  };
}
