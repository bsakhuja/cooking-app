import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { deleteAccount, exportData } from './data/account';

export const PolicyLinks = () => (
  <><a href="/privacy.html" target="_blank">Privacy policy</a> · <a href="/terms.html" target="_blank">Terms</a></>
);

export function DeleteAccount({ db }: { db: SupabaseClient }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function remove() {
    setBusy(true);
    setMsg('Deleting…');
    try {
      await deleteAccount(db);
    } catch (e) {
      setMsg((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <details>
      <summary>Delete my account</summary>
      <div className="settings">
        <p>This cannot be undone. Your sign-in is deleted, along with your ratings.</p>
        <p>If you are the only one who signs in to your household, its recipes, photos, plans, cooking history and grocery list are deleted too. If someone else signs in, the household stays with them. To erase it all, remove their sign-in first.</p>
        <label>Type DELETE to confirm<input value={typed} autoCapitalize="characters" autoComplete="off" onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} /></label>
        <button type="button" disabled={busy || typed.trim().toUpperCase() !== 'DELETE'} onClick={remove}>Delete my account for good</button>
        {msg && <p className="msg" role="status">{msg}</p>}
      </div>
    </details>
  );
}

export function Account({ db }: { db: SupabaseClient }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function download() {
    setBusy(true);
    setMsg('Gathering your data…');
    try {
      const file = await exportData(db, (done, total) => setMsg(`Photos ${done} of ${total}…`));
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = 'simmer-and-fig-data.zip';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      setMsg('Downloaded.');
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="settings">
      <h2>Privacy and your data</h2>
      <p>Download a copy of your household’s data: a zip with your recipes, photos, plans, history and settings.</p>
      <button type="button" disabled={busy} onClick={download}>Download my data</button>
      {msg && <p className="msg" role="status">{msg}</p>}
      <p><PolicyLinks /></p>
      <DeleteAccount db={db} />
    </div>
  );
}
