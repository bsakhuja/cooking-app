import { useState, type FormEvent } from 'react';
import { roster, withEaters, type Eater } from './core/eaters';
import { addDays } from './core/planner';
import { today, type Store } from './store';

const PORTIONS: [number, string][] = [[1.5, '1½ portions'], [1, '1 portion'], [0.75, '¾ portion'], [0.5, 'Half'], [0.25, '¼ portion']];
const short = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

function AwayForm({ name, onAdd }: { name: string; onAdd: (from: string, to: string) => void }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  return (
    <div className="away-add">
      <label>First day<input type="date" aria-label={`${name} away from`} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
      <label>Last day<input type="date" aria-label={`${name} away until`} min={from} value={to} onChange={(e) => setTo(e.target.value)} /></label>
      <button type="button" disabled={!from} onClick={() => { onAdd(from, to > from ? to : from); setFrom(''); setTo(''); }}>Add</button>
    </div>
  );
}

/** The household list: who eats here, how much, and when they are away. Changes save as they are made. */
export function EaterList({ st }: { st: Store }) {
  const eaters = roster(st.settings);
  const save = (next: Eater[]) => st.saveSettings(withEaters(st.settings, next));
  const change = (id: string, patch: Partial<Eater>) => save(eaters.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  const recent = addDays(today(), -14); // older trips are dropped; the last two weeks still matter to history
  const named = (name: string): Eater => ({ id: crypto.randomUUID(), name, portion: 1 });
  return (
    <section className="settings eaters">
      <h2>Who eats here</h2>
      <small>Everyone here is counted at every dinner unless you leave them out or they are away. Add kids too; they need no sign-in.</small>
      {!eaters.length && st.people.length > 0 && !st.local &&
        <button type="button" onClick={() => save(st.people.map(named))}>Start with {st.people.join(' and ')}</button>}
      {eaters.map((e) => (
        <div key={e.id} className="eater">
          <div className="actions">
            <b className="grow">{e.name}</b>
            <select aria-label={`Portion for ${e.name}`} value={e.portion} onChange={(x) => change(e.id, { portion: Number(x.target.value) })}>
              {PORTIONS.map(([n, text]) => <option key={n} value={n}>{text}</option>)}
            </select>
            <button type="button" aria-label={`Remove ${e.name}`}
              onClick={() => confirm(`Remove ${e.name} from who eats here?`) && save(eaters.filter((x) => x.id !== e.id))}>Remove</button>
          </div>
          <details>
            <summary>Away dates{e.away?.some((a) => a.to >= today()) ? ': ' + e.away.filter((a) => a.to >= today()).map((a) => a.from === a.to ? short(a.from) : `${short(a.from)} to ${short(a.to)}`).join(', ') : ''}</summary>
            {e.away?.map((a, i) => (
              <div key={`${a.from}|${a.to}|${i}`} className="actions">
                <span className="grow">{short(a.from)}{a.to !== a.from && ` to ${short(a.to)}`}</span>
                <button type="button" aria-label={`Remove ${e.name}'s dates from ${short(a.from)}`}
                  onClick={() => change(e.id, { away: e.away!.filter((_, n) => n !== i) })}>Remove</button>
              </div>
            ))}
            <AwayForm name={e.name} onAdd={(from, to) =>
              change(e.id, { away: [...(e.away ?? []), { from, to }].filter((a) => a.to >= recent).sort((a, b) => a.from.localeCompare(b.from)) })} />
          </details>
        </div>
      ))}
      <form className="actions" onSubmit={(x: FormEvent<HTMLFormElement>) => {
        x.preventDefault();
        const form = x.currentTarget;
        const name = String(new FormData(form).get('name')).trim();
        if (!name) return;
        save([...eaters, named(name)]);
        form.reset();
      }}>
        <input name="name" aria-label="Name" placeholder="Add a person" maxLength={60} />
        <button>Add</button>
      </form>
    </section>
  );
}
