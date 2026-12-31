import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { AISLES, buildList, DEFAULT_STAPLES, isChecked, isStaple, mealFactor, plannedMeals, plannedRecipes, type GroceryItem, type GroceryMark } from './core/grocery';
import { extraPeople, guestNight } from './core/guests';
import { addDays, weekDates, weekStart } from './core/planner';
import { localGrocery, type GroceryStore } from './data/grocery';
import { today, type Store } from './store';

const REFRESH_MS = 5000;

/** Check-offs for one week, kept current with other devices by polling while the list is on screen. */
function useMarks(store: GroceryStore, week: string) {
  const [marks, setMarks] = useState<GroceryMark[]>([]);
  const [error, setError] = useState('');
  const writes = useRef({ pending: 0, count: 0, queue: Promise.resolve() });

  const refresh = useCallback(async (live: () => boolean) => {
    const w = writes.current;
    const before = w.count;
    if (w.pending) return;
    try {
      const next = await store.list(week);
      // A tick made while this was loading is newer than what came back.
      if (live() && before === w.count) { setMarks(next); setError(''); }
    } catch (e) {
      if (live()) setError(`Could not load check-offs: ${(e as Error).message}`);
    }
  }, [store, week]);

  useEffect(() => {
    let current = true;
    const run = () => { if (document.visibilityState === 'visible') void refresh(() => current); };
    setMarks([]);
    run();
    const timer = setInterval(run, REFRESH_MS);
    document.addEventListener('visibilitychange', run);
    return () => { current = false; clearInterval(timer); document.removeEventListener('visibilitychange', run); };
  }, [refresh]);

  // Writes run in order, so ticking and unticking quickly cannot arrive reversed.
  const write = (next: (all: GroceryMark[]) => GroceryMark[], op: () => Promise<void>) => {
    const w = writes.current;
    w.pending++;
    w.count++;
    setMarks(next);
    w.queue = w.queue.then(op)
      .then(() => setError(''))
      .catch((e: Error) => setError(`Not saved: ${e.message}`))
      .finally(() => { w.pending--; });
  };
  return {
    marks,
    error,
    save: (m: GroceryMark) => write((all) => [...all.filter((x) => x.key !== m.key), m], () => store.save(week, m)),
    remove: (key: string) => write((all) => all.filter((x) => x.key !== key), () => store.remove(week, key)),
  };
}

/** On a weekend, shop for next week if it is already planned. */
function defaultWeek(st: Store) {
  const now = today();
  const thisWeek = weekStart(now);
  const next = addDays(thisWeek, 7);
  const weekend = weekDates(thisWeek).indexOf(now) >= 5;
  return weekend && plannedRecipes(next, st.plan, st.recipes).length ? next : thisWeek;
}

const label = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function Groceries({ st, store = localGrocery }: { st: Store; store?: GroceryStore }) {
  const [start, setStart] = useState(() => defaultWeek(st));
  const { marks, error, save, remove } = useMarks(store, start);
  const staples = st.settings.staples ?? DEFAULT_STAPLES;
  const servings = st.settings.servings ?? 0;
  const meals = plannedMeals(start, st.plan, st.recipes);
  const planned = meals.map((m) => m.recipe);
  const extra = meals.map((m) => (m.meal === 'dinner' ? extraPeople(guestNight(m.date, st.weeks), st.settings) : 0));
  const items = buildList(planned, servings, staples, extra);
  const added = marks.filter((m) => m.manual);

  const row = (item: GroceryItem) => {
    const checked = isChecked(item, marks);
    return (
      <li key={item.key} className={checked ? 'checked' : ''}>
        <label>
          <input type="checkbox" checked={checked}
            onChange={() => save({ key: item.key, name: item.name, amount: item.amount, checked: !checked, manual: false })} />
          <span><b>{item.name}</b> {item.amount}<small>{item.recipes.join(' · ')}</small></span>
        </label>
        <button onClick={() => st.saveSettings({
          ...st.settings,
          staples: item.staple ? staples.filter((s) => !item.name.split(' and ').some((part) => isStaple(part, [s]))) : [...staples, item.key],
        })}>{item.staple ? 'Not a staple' : 'Always have'}</button>
      </li>
    );
  };

  function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const name = String(new FormData(form).get('item')).trim();
    if (!name) return;
    save({ key: `manual:${crypto.randomUUID()}`, name, amount: '', checked: false, manual: true });
    form.reset();
  }

  const hidden = items.filter((i) => i.staple);
  return (
    <section className="groceries">
      <div className="weeknav">
        <button onClick={() => setStart(addDays(start, -7))} aria-label="Previous week">‹</button>
        <b>Week of {label(start)}</b>
        <button onClick={() => setStart(addDays(start, 7))} aria-label="Next week">›</button>
      </div>
      {error && <p className="msg">{error}</p>}
      {planned.length ? (
        <details>
          <summary>{planned.length} planned {planned.length === 1 ? 'recipe' : 'recipes'}</summary>
          <ul>{planned.map((r, n) => (
            <li key={n}>{r.title} <small>{!servings && !extra[n] ? '' : r.servings ? `scaled ${Math.round(mealFactor(r, servings, extra[n]) * 100) / 100}×${extra[n] ? ` for ${extra[n]} extra` : ''}` : 'no serving count, not scaled'}</small></li>
          ))}</ul>
        </details>
      ) : <p>No approved dinners this week. Approve a week on the Week tab and the list fills in.</p>}
      <div className="aisles">
      {AISLES.map((aisle) => {
        const here = items.filter((i) => !i.staple && i.aisle === aisle);
        return here.length ? <div key={aisle} className="aisle"><h2>{aisle}</h2><ul>{here.map(row)}</ul></div> : null;
      })}
      <div className="aisle">
      <h2>Added by hand</h2>
      <ul>
        {added.map((m) => (
          <li key={m.key} className={m.checked ? 'checked' : ''}>
            <label><input type="checkbox" checked={m.checked} onChange={() => save({ ...m, checked: !m.checked })} /><span><b>{m.name}</b></span></label>
            <button onClick={() => remove(m.key)}>Remove</button>
          </li>
        ))}
      </ul>
      <form className="actions" onSubmit={add}><input name="item" placeholder="Add an item" /> <button className="primary">Add</button></form>
      </div>
      </div>
      {!!hidden.length && <details><summary>Pantry staples, hidden ({hidden.length})</summary><ul>{hidden.map(row)}</ul></details>}
    </section>
  );
}
