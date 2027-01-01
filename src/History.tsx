import { useState } from 'react';
import type { CookLogEntry, Recipe } from './core/types';
import { today, type Store } from './store';

/** What is being rated: a cook that just happened, or a dish made before there was a date to record. */
export interface Rating {
  recipe: Recipe; cooked: boolean;
  entry?: CookLogEntry; // a cook already in the history that still needs its rating
  preset?: Record<string, number>;
}

function Stars({ name, value, onChange }: { name: string; value: number; onChange: (n: number) => void }) {
  return (
    <fieldset className="stars">
      <legend>{name}</legend>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" className={n <= value ? 'on' : ''} aria-pressed={n === value}
          aria-label={`${n} of 5`} onClick={() => onChange(n === value ? 0 : n)}>★</button>
      ))}
    </fieldset>
  );
}

export function RatePrompt({ rating, people, onCooked, onStars, onClose, onNotCooked }: {
  rating: Rating; people: string[];
  onCooked: (ratings: Record<string, number>, date: string) => void;
  onStars: (n: number, date?: string) => void; onClose: () => void;
  onNotCooked?: () => void; // removes the history entry being rated
}) {
  const { recipe, cooked } = rating;
  const [each, setEach] = useState<Record<string, number>>(rating.preset ?? {});
  const [one, setOne] = useState(recipe.rating ?? 0);
  // A cook defaults to today. "Made this before" has no date unless one is picked.
  const [date, setDate] = useState(rating.entry?.date ?? (cooked ? today() : ''));
  const past = date && date <= today() ? date : '';
  const rated = Object.fromEntries(Object.entries(each).filter(([, v]) => v));
  const any = cooked ? Object.keys(rated).length > 0 : one > 0;

  return (
    <aside className="sheet rate">
      <div role="dialog" aria-label="Rate this recipe">
        <h3>How was it?</h3>
        <p>{recipe.title}</p>
        <label className="when">{cooked ? 'Date cooked' : 'Date cooked, if you remember'}
          <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
        </label>
        {cooked
          ? people.map((p) => <Stars key={p} name={p} value={each[p] ?? 0} onChange={(n) => setEach({ ...each, [p]: n })} />)
          : <Stars name="Rating" value={one} onChange={setOne} />}
        <div className="actions">
          <button className="primary grow" disabled={!any || (cooked && !past)} onClick={() => (cooked ? onCooked(rated, past) : onStars(one, past))}>Save rating</button>
          <button disabled={cooked && !past} onClick={() => (cooked ? onCooked({}, past) : past ? onStars(0, past) : onClose())}>Skip rating</button>
          {cooked && <button onClick={onNotCooked ?? onClose}>Didn’t cook it</button>}
          {onNotCooked && <button onClick={onClose}>Cancel</button>}
        </div>
      </div>
    </aside>
  );
}

const day = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function Entry({ st, entry, title, onOpen }: { st: Store; entry: CookLogEntry; title?: string; onOpen?: () => void }) {
  const scores = Object.entries(entry.ratings).map(([who, n]) => `${who} ★ ${n}`).join(' · ');
  return (
    <li>
      <div>
        {title && <button className="link" onClick={onOpen}>{title}</button>}
        <span>{day(entry.date)}</span>
        <small>{scores || 'Not rated'}</small>
        {entry.notes && <small>{entry.notes}</small>}
      </div>
      <button className="remove" onClick={() => {
        if (window.confirm(`Remove the ${day(entry.date)} entry from your cooking history?`)) st.removeLog(entry.id);
      }}>Remove</button>
    </li>
  );
}

const newestFirst = (log: CookLogEntry[]) => [...log].sort((a, b) => b.date.localeCompare(a.date));

/** One recipe's history, shown on the recipe itself. */
export function CookHistory({ st, recipeId }: { st: Store; recipeId: string }) {
  const entries = newestFirst(st.log.filter((e) => e.recipeId === recipeId));
  if (!entries.length) return null;
  return (
    <>
      <h4>Cooking history</h4>
      <ul className="history">{entries.map((e) => <Entry key={e.id} st={st} entry={e} />)}</ul>
    </>
  );
}

export function HistoryView({ st, onOpen }: { st: Store; onOpen: (r: Recipe) => void }) {
  const byId = new Map(st.recipes.map((r) => [r.id, r]));
  return (
    <section className="history-page">
      <h1>Cooking history</h1>
      {!st.log.length && <p>Nothing yet. Tap “Done cooking” or “I cooked this” on a recipe and it shows up here.</p>}
      <ul className="history">
        {newestFirst(st.log).map((e) => {
          const r = byId.get(e.recipeId);
          return <Entry key={e.id} st={st} entry={e} title={r?.title ?? 'Missing recipe'} onOpen={() => r && onOpen(r)} />;
        })}
      </ul>
    </section>
  );
}
