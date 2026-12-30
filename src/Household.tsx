import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Remote } from './data/supabase';

type Data = Awaited<ReturnType<Remote['household']['load']>>;

/** Who shares this household. The database enforces who may do what; this only offers what will work. */
export function Household({ api, onPeople }: { api: Remote['household']; onPeople: (names: string[]) => void }) {
  const [data, setData] = useState<Data>();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const next = await api.load();
    setData(next);
    onPeople(next.members.map((m) => m.name));
  }, [api, onPeople]);
  useEffect(() => {
    load().catch((e: Error) => setMsg(e.message));
  }, [load]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMsg('');
    try {
      await action();
      await load();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    run(async () => {
      await api.invite(String(f.get('email')).trim().toLowerCase(), String(f.get('name')).trim());
      form.reset();
    });
  }

  const owner = data?.members.some((m) => m.me && m.owner);

  return (
    <div className="settings">
      <h2>Household</h2>
      {data && <ul className="members">
        {data.members.map((m) => (
          <li key={m.id}>
            <span><b>{m.name}</b><small>{[m.me && 'You', m.owner && 'Owner'].filter(Boolean).join(' · ')}</small></span>
            {owner && !m.me && <button type="button" disabled={busy} onClick={() => {
              if (confirm(`Remove ${m.name}? They lose access right away. Their ratings and cook history stay.`)) run(() => api.remove(m.id));
            }}>Remove</button>}
            {m.me && !m.owner && <button type="button" disabled={busy} onClick={() => {
              if (confirm('Leave this household? You lose access to its recipes and plans.'))
                api.remove(m.id).then(() => location.reload(), (e: Error) => setMsg(e.message));
            }}>Leave</button>}
          </li>
        ))}
        {data.invites.map((i) => (
          <li key={i.email}>
            <span><b>{i.name}</b><small>Invited · {i.email}</small></span>
            {owner && <button type="button" disabled={busy} onClick={() => run(() => api.cancelInvite(i.email))}>Cancel</button>}
          </li>
        ))}
      </ul>}
      {owner && <form className="settings" onSubmit={add}>
        <label>Name<input name="name" maxLength={60} required /></label>
        <label>Email<input name="email" type="email" required /></label>
        <button className="primary" disabled={busy}>Add member</button>
        <small>No email is sent from here. Ask them to open {location.origin} and sign in with this address, then accept the invite. This does not work for someone who has already set up their own household.</small>
      </form>}
      {data && !owner && <small>Only the household owner can add or remove other people.</small>}
      {msg && <p className="msg">{msg}</p>}
      <button type="button" onClick={() => api.signOut().catch((e: Error) => setMsg(e.message))}>Sign out</button>
    </div>
  );
}
