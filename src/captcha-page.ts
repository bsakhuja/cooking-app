import { showCaptcha, siteKey } from './turnstile';

declare global { interface Window { webkit?: { messageHandlers?: { captcha?: { postMessage(token: string): void } } } } }

// An empty token tells the app to sign in without one: right when the check is off, and otherwise
// Supabase refuses with its own message.
const send = (token: string) => window.webkit?.messageHandlers?.captcha?.postMessage(token);
if (siteKey) showCaptcha(document.getElementById('check')!, send, () => send(''));
else send('');
