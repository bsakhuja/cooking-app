import { useCallback, useState, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Captcha } from './Captcha';
import { authMessage, linkError } from './core/signin';
import { PolicyLinks } from './Account';
import { DELETED } from './data/account';
import { siteKey } from './turnstile';

// Kept so the code box is still there if the phone reloads the app while you read your email.
const SENT = 'signin-email';
const HOUR = 60 * 60 * 1000;

function pending(): string {
  try {
    const { email, at } = JSON.parse(localStorage.getItem(SENT) ?? '{}');
    return email && Date.now() - at < HOUR ? email : '';
  } catch {
    return '';
  }
}

export default function SignIn({ db }: { db: SupabaseClient }) {
  const [failed] = useState(() => linkError(location.hash));
  const [sentTo, setSentTo] = useState(() => (failed ? '' : pending()));
  const [msg, setMsg] = useState(failed ?? '');
  const [busy, setBusy] = useState(false);
  const [usePassword, setUsePassword] = useState(false);
  const [deleted, setDeleted] = useState(() => sessionStorage.getItem(DELETED) === 'yes');

  // Each token works once: `round` redraws the check after every attempt and every change of form.
  const [captchaToken, setCaptchaToken] = useState('');
  const [round, setRound] = useState(0);
  const redraw = () => { setCaptchaToken(''); setRound((n) => n + 1); };
  const captchaFailed = useCallback(() => setMsg('The security check did not load. Check your connection or content blocker, then reload.'), []);
  const captcha = <Captcha key={`${usePassword}-${round}`} onToken={setCaptchaToken} onFail={captchaFailed} />;
  const waiting = busy || (!!siteKey && !captchaToken);
  const options = captchaToken ? { captchaToken } : {};

  async function submit(e: FormEvent<HTMLFormElement>, action: (f: FormData) => Promise<void>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setMsg('');
    try { await action(form); } catch (err) { setMsg(authMessage(err as Error)); }
    redraw();
    setBusy(false);
  }

  if (deleted)
    return (
      <div className="signin">
        <h1>Account deleted</h1>
        <p>Your sign-in and ratings are gone. Thanks for cooking with Simmer &amp; Fig.</p>
        <button type="button" className="primary" onClick={() => { sessionStorage.removeItem(DELETED); setDeleted(false); }}>Done</button>
      </div>
    );
  if (usePassword)
    return (
      <form className="signin" key="password" onSubmit={(e) => submit(e, async (f) => {
        const { error } = await db.auth.signInWithPassword({ email: String(f.get('email')).trim(), password: String(f.get('password')), options });
        if (error) throw error;
        localStorage.removeItem(SENT);
      })}>
        <h1>Simmer &amp; Fig</h1>
        <input name="email" type="email" autoComplete="username" placeholder="Email" defaultValue={sentTo || pending()} required />
        <input name="password" type="password" autoComplete="current-password" placeholder="Password" required />
        {captcha}
        <button className="primary" disabled={waiting}>Sign in</button>
        <button type="button" onClick={() => { setUsePassword(false); setMsg(''); redraw(); }}>Email me a link instead</button>
        <p>{msg}</p>
      </form>
    );
  const passwordInstead = <button type="button" onClick={() => { setUsePassword(true); setMsg(''); redraw(); }}>Use a password instead</button>;
  if (sentTo)
    return (
      <form className="signin" key="code" onSubmit={(e) => submit(e, async (f) => {
        const token = String(f.get('code')).replace(/\s/g, '');
        const { error } = await db.auth.verifyOtp({ email: sentTo, token, type: 'email' });
        if (error) throw error;
        localStorage.removeItem(SENT);
      })}>
        <h1>Check your email</h1>
        <p>We emailed {sentTo}. If the email has a code, type it here. Otherwise tap its link, which signs in only the browser it opens in.</p>
        <input name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="Code from the email" required />
        <button className="primary" disabled={busy}>Sign in</button>
        <button type="button" onClick={() => { localStorage.removeItem(SENT); setSentTo(''); setMsg(''); redraw(); }}>Send another or change email</button>
        {passwordInstead}
        <p>{msg}</p>
      </form>
    );
  return (
    <form className="signin" key="email" onSubmit={(e) => submit(e, async (f) => {
      const email = String(f.get('email')).trim();
      const { error } = await db.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin, ...options } });
      if (error) throw error;
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
      localStorage.setItem(SENT, JSON.stringify({ email, at: Date.now() }));
      setSentTo(email);
    })}>
      <h1>Simmer &amp; Fig</h1>
      <input name="email" type="email" placeholder="Email" defaultValue={pending()} required />
      {captcha}
      <button className="primary" disabled={waiting}>Email me a sign-in link</button>
      {passwordInstead}
      <p>{msg}</p>
      <small>By signing in you agree to the terms. <PolicyLinks /></small>
    </form>
  );
}
