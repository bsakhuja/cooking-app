import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AwayPlanner, tripLabel } from './Away';
import { roster, withEaters, type Eater } from './core/eaters';
import { words } from './core/words';
import type { Remote } from './data/supabase';
import { today, type Store } from './store';

type Data = Awaited<ReturnType<Remote['household']['load']>>;
type Api = Remote['household'];

const PORTIONS: [number, string][] = [[1.5, '1½ portions'], [1, '1 portion'], [0.75, '¾ portion'], [0.5, 'Half'], [0.25, '¼ portion']];
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Sign-ins for the household. The database enforces who may do what; this only offers what will work. */
function useAccounts(api: Api | undefined, onPeople: (names: string[]) => void) {
  const [data, setData] = useState<Data>();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!api) return;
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
  return { api, data, msg, setMsg, busy, run, owner: !!data?.members.some((m) => m.me && m.owner) };
}

type Accounts = ReturnType<typeof useAccounts>;

function SignInForm({ name, accounts }: { name: string; accounts: Accounts }) {
  return (
    <form className="actions" onSubmit={(e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const email = String(new FormData(e.currentTarget).get('email')).trim().toLowerCase();
      accounts.run(() => accounts.api!.invite(email, name));
    }}>
      <input name="email" type="email" aria-label={`Email for ${name}`} placeholder="Email, to let them sign in" required />
      <button disabled={accounts.busy}>Invite</button>
    </form>
  );
}

/**
 * Everyone in the household in one list: who eats here, how much and what they like, and who can sign in. A sign-in
 * and a person at the table are matched by name. Changes save as they are made.
 */
export function People({ st, accounts }: { st: Store; accounts?: Accounts }) {
  const eaters = roster(st.settings);
  const members = accounts?.data?.members ?? [];
  const invites = accounts?.data?.invites ?? [];
  const owner = !!accounts?.owner;
  const save = (next: Eater[]) => st.saveSettings(withEaters(st.settings, next));
  const change = (id: string, patch: Partial<Eater>) => save(eaters.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  const named = (name: string): Eater => ({ id: crypto.randomUUID(), name, portion: 1 });
  // Starting the list with someone new must not leave out those who already sign in.
  const add = (name: string) => save([...(eaters.length ? eaters : members.map((m) => named(m.name))), named(name)]
    .filter((e, i, all) => all.findIndex((x) => same(x.name, e.name)) === i));

  const signIn = (name: string) => {
    const m = members.find((x) => same(x.name, name));
    const i = invites.find((x) => same(x.name, name));
    const tags = m ? [m.me && 'You', m.owner && 'Owner', 'Can sign in'] : i ? [`Invited · ${i.email}`] : [];
    const buttons = (
      <>
        {m && owner && !m.me && <button type="button" disabled={accounts!.busy} onClick={() => {
          if (confirm(`Remove ${m.name}’s sign-in? They lose access right away. Their ratings and cook history stay.`)) accounts!.run(() => accounts!.api!.remove(m.id));
        }}>Remove sign-in</button>}
        {m?.me && !m.owner && <button type="button" onClick={() => {
          if (confirm('Leave this household? You lose access to its recipes and plans.'))
            accounts!.api!.remove(m.id).then(() => location.reload(), (e: Error) => accounts!.setMsg(e.message));
        }}>Leave household</button>}
        {!m && i && <button type="button" onClick={() => navigator.clipboard.writeText(
          `Join our household on Simmer & Fig: open ${location.origin}, sign in with ${i.email} and press Join. Don't set up a new household.`,
        ).then(() => accounts!.setMsg('Invite message copied. Send it to them yourself.'), () => accounts!.setMsg('Could not copy.'))}>Copy invite message</button>}
        {!m && i && owner && <button type="button" disabled={accounts!.busy} onClick={() => accounts!.run(() => accounts!.api!.cancelInvite(i.email))}>Cancel invite</button>}
      </>
    );
    return { tags: tags.filter(Boolean).join(' · '), buttons, invite: !m && !i && owner };
  };

  const others = [...members.map((m) => m.name), ...invites.map((i) => i.name)].filter((n, i, all) =>
    !eaters.some((e) => same(e.name, n)) && all.findIndex((x) => same(x, n)) === i);

  return (
    <div className="people">
      <small>Everyone here is counted at every dinner unless you leave them out or they are away. Add kids too; they need no sign-in.</small>
      {eaters.map((e) => {
        const s = signIn(e.name);
        const next = e.away?.find((a) => a.to >= today());
        return (
          <div key={e.id} className="eater">
            <div className="actions">
              <span className="grow"><b>{e.name}</b>
                <small>{[s.tags, next && `Away ${tripLabel(next)}`, e.likes?.length && `Likes ${e.likes.join(', ')}`].filter(Boolean).join(' · ')}</small>
              </span>
              <select aria-label={`Portion for ${e.name}`} value={e.portion} onChange={(x) => change(e.id, { portion: Number(x.target.value) })}>
                {PORTIONS.map(([n, text]) => <option key={n} value={n}>{text}</option>)}
              </select>
            </div>
            <details>
              <summary>Edit {e.name}</summary>
              <label>Likes, comma separated
                <input key={String(e.likes)} defaultValue={e.likes?.join(', ')} placeholder="Optional, such as tacos, salmon" maxLength={200}
                  onBlur={(x) => words(x.target.value).join() !== (e.likes ?? []).join() && change(e.id, { likes: words(x.target.value) })} />
              </label>
              {s.invite && <SignInForm name={e.name} accounts={accounts!} />}
              <div className="actions">
                <button type="button" onClick={() => confirm(`Stop counting ${e.name} at dinners?`) && save(eaters.filter((x) => x.id !== e.id))}>Remove from dinners</button>
                {s.buttons}
              </div>
            </details>
          </div>
        );
      })}
      {others.map((name) => {
        const s = signIn(name);
        return (
          <div key={name} className="eater">
            <span><b>{name}</b><small>{[s.tags, 'Not counted at dinners'].filter(Boolean).join(' · ')}</small></span>
            <div className="actions">
              <button type="button" onClick={() => add(name)}>Count at dinners</button>
              {s.buttons}
            </div>
          </div>
        );
      })}
      <form className="actions" onSubmit={(x: FormEvent<HTMLFormElement>) => {
        x.preventDefault();
        const form = x.currentTarget;
        const name = String(new FormData(form).get('name')).trim();
        if (!name) return;
        add(name);
        form.reset();
      }}>
        <input name="name" aria-label="Name" placeholder="Add a person" maxLength={60} />
        <button>Add</button>
      </form>
    </div>
  );
}

/** The one place in Settings for the household: people, away dates and sign-ins. */
export function Household({ st, api }: { st: Store; api?: Api }) {
  const accounts = useAccounts(api, st.setPeople);
  const { data, owner, msg, setMsg } = accounts;
  return (
    <section className="settings">
      <h2>Household</h2>
      <People st={st} accounts={accounts} />
      {roster(st.settings).length > 0 && <details>
        <summary>Away dates</summary>
        <AwayPlanner st={st} />
      </details>}
      {owner && <small>To let someone sign in, open them above and invite their email. No email is sent from here: after inviting, use “Copy invite message” and send it to them. This does not work for someone who has already set up their own household.</small>}
      {data && !owner && <small>Only the household owner can invite or remove sign-ins.</small>}
      {msg && <p className="msg">{msg}</p>}
      {api && <button type="button" onClick={() => api.signOut().catch((e: Error) => setMsg(e.message))}>Sign out</button>}
    </section>
  );
}
