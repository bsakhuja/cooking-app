import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import App from './App';
import SignIn from './SignIn';
import Authorize from './Authorize';
import { DeleteAccount, PolicyLinks } from './Account';
import { loadHousehold, pendingInvites, remote, supabase, type Invite } from './data/supabase';
import { Loading } from './Loading';

/** Local mode renders the app directly; with Supabase keys it requires sign-in and a household first. */
export default function Root() {
  return supabase ? <SignedIn /> : <App />;
}

function SignedIn() {
  const db = supabase!;
  const [session, setSession] = useState<Session | null>();
  const [home, setHome] = useState<{ id: string; people: string[] } | null>();
  const [invites, setInvites] = useState<Invite[]>([]);
  const [msg, setMsg] = useState('');
  const userId = session?.user.id;

  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((_e, s) => {
      // Signing in by the emailed link skips the code screen, which would otherwise come back after signing out.
      if (s) localStorage.removeItem('signin-email');
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, [db]);

  useEffect(() => {
    setHome(undefined);
    setInvites([]);
    setMsg('');
    if (!userId) return;
    (async () => {
      const found = await loadHousehold(db);
      // Fetched first, so the setup screen never appears without the invites on it.
      if (!found) setInvites(await pendingInvites(db));
      setHome(found);
    })().catch((e: Error) => setMsg(e.message));
  }, [db, userId]);

  const api = useMemo(() => (home ? remote(db, home.id) : undefined), [db, home]);

  async function submit(e: FormEvent<HTMLFormElement>, action: (f: FormData) => Promise<void>) {
    e.preventDefault();
    try { await action(new FormData(e.currentTarget)); } catch (err) { setMsg((err as Error).message); }
  }

  if (session === undefined) return <Loading full />;
  if (!session) return <SignIn db={db} />;
  async function join(household: string) {
    try {
      const { error } = await db.rpc('join_household', { household });
      if (error) throw new Error(error.message);
      setHome(await loadHousehold(db));
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  if (home === null)
    return (
      <form className="signin" onSubmit={(e) => submit(e, async (f) => {
        const { error } = await db.rpc('create_household', { household_name: f.get('household'), person: f.get('person') });
        if (error) throw new Error(error.message);
        const made = await loadHousehold(db);
        // Shows the first steps on Home. Only a nicety, so a failure here does not hold up setup.
        if (made) await db.from('households').update({ settings: { gettingStarted: true } }).eq('id', made.id);
        setHome(made);
      })}>
        {invites.map((i) => (
          <div className="signin-invite" key={i.household_id}>
            <p>{i.invited_by} invited you to “{i.household_name}”. Only join if you know them: they will see what you add.</p>
            <button type="button" className="primary" onClick={() => join(i.household_id)}>Join “{i.household_name}”</button>
          </div>
        ))}
        <h1>{invites.length ? 'Or set up your own' : 'Set up your household'}</h1>
        <input name="household" placeholder="Household name" required />
        <input name="person" placeholder="Your name" required />
        <button className="primary">Create</button>
        <p>{msg}</p>
        <button type="button" onClick={() => db.auth.signOut({ scope: 'local' })}>Sign out</button>
        <small><PolicyLinks /></small>
        <div className="settings"><DeleteAccount db={db} /></div>
      </form>
    );
  if (!home || !api) return msg ? <p>{msg}</p> : <Loading full />;
  if (location.pathname === '/oauth/authorize') return <Authorize db={db} />;
  return <App key={home.id} api={api} people={home.people} />;
}
