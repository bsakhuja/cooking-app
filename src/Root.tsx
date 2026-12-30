import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import App from './App';
import { loadHousehold, remote, supabase } from './data/supabase';

/** Local mode renders the app directly; with Supabase keys it requires sign-in and a household first. */
export default function Root() {
  return supabase ? <SignedIn /> : <App />;
}

function SignedIn() {
  const db = supabase!;
  const [session, setSession] = useState<Session | null>();
  const [home, setHome] = useState<{ id: string; people: string[] } | null>();
  const [msg, setMsg] = useState('');
  const userId = session?.user.id;

  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [db]);

  useEffect(() => {
    setHome(undefined);
    if (userId) loadHousehold(db).then(setHome).catch((e: Error) => setMsg(e.message));
  }, [db, userId]);

  const api = useMemo(() => (home ? remote(db, home.id) : undefined), [db, home]);

  async function submit(e: FormEvent<HTMLFormElement>, action: (f: FormData) => Promise<void>) {
    e.preventDefault();
    try { await action(new FormData(e.currentTarget)); } catch (err) { setMsg((err as Error).message); }
  }

  if (session === undefined) return <p>Loading…</p>;
  if (!session)
    return (
      <form className="signin" onSubmit={(e) => submit(e, async (f) => {
        const { error } = await db.auth.signInWithOtp({ email: String(f.get('email')), options: { emailRedirectTo: location.origin } });
        setMsg(error ? error.message : 'Check your email for a sign-in link.');
      })}>
        <h1>Second Helping</h1>
        <input name="email" type="email" placeholder="Email" required />
        <button className="primary">Email me a sign-in link</button>
        <p>{msg}</p>
      </form>
    );
  if (home === null)
    return (
      <form className="signin" onSubmit={(e) => submit(e, async (f) => {
        const { error } = await db.rpc('create_household', { household_name: f.get('household'), person: f.get('person') });
        if (error) throw new Error(error.message);
        setHome(await loadHousehold(db));
      })}>
        <h1>Set up your household</h1>
        <input name="household" placeholder="Household name" required />
        <input name="person" placeholder="Your name" required />
        <button className="primary">Create</button>
        <p>{msg}</p>
      </form>
    );
  if (!home || !api) return <p>{msg || 'Loading…'}</p>;
  return <App key={home.id} api={api} people={home.people} />;
}
