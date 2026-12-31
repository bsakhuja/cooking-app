import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { parseAuthRequest, returnUrl, type AuthRequest } from './core/oauth';

/** The screen an AI agent opens to ask for access. Nothing is granted until the person presses Allow. */
export default function Authorize({ db }: { db: SupabaseClient }) {
  const [{ req, problem }] = useState<{ req?: AuthRequest; problem?: string }>(() => {
    try { return { req: parseAuthRequest(location.search, location.origin) }; } catch (e) { return { problem: (e as Error).message }; }
  });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  if (!req)
    return (
      <div className="signin">
        <h1>Can’t connect</h1>
        <p>{problem}</p>
        <a href="/">Back to Simmer &amp; Fig</a>
      </div>
    );
  const to = new URL(req.redirectUri);

  async function allow() {
    setBusy(true);
    const { data, error } = await db.rpc('oauth_approve', { client: req!.clientId, redirect: req!.redirectUri, challenge: req!.challenge });
    if (error) {
      setMsg(error.message);
      setBusy(false);
    } else location.assign(returnUrl(req!, location.origin, { code: data as string }));
  }

  return (
    <div className="signin">
      <h1>Connect an app?</h1>
      <p>An app calling itself “{req.client.name}” wants to read your recipes, save draft weeks, log cooks and add recipes. It cannot approve a week, or change or delete recipes.</p>
      <p>It will return to <strong>{to.host ? `${to.protocol}//${to.host}` : to.protocol}</strong>. Allow only if you just started connecting and recognize that address.</p>
      <button type="button" className="primary" disabled={busy} onClick={allow}>Allow</button>
      <button type="button" onClick={() => location.assign(returnUrl(req, location.origin, { error: 'access_denied' }))}>Cancel</button>
      <p>{msg}</p>
    </div>
  );
}
