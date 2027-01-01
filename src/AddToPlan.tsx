import { useState } from 'react';
import { nobodyEating } from './core/eaters';
import { dinnersOn } from './core/leftovers';
import { nextFreeNight } from './core/home';
import { EMPTY_WEEK, weekStart } from './core/planner';
import type { Recipe } from './core/types';
import { today, type Store } from './store';

const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

/** The nights from today that already have this recipe. */
function plannedNights(id: string, st: Pick<Store, 'plan' | 'weeks'>, from: string): string[] {
  const dates = [...st.plan, ...Object.values(st.weeks).flatMap((w) => w.draft ?? [])].map((s) => s.date);
  return [...new Set(dates)].filter((d) => d >= from && dinnersOn(d, st.weeks, st.plan).includes(id)).sort();
}

/** Puts a recipe on any dinner from today on. */
export function AddToPlan({ st, recipe, onClose }: { st: Store; recipe: Recipe; onClose: () => void }) {
  const now = today();
  const [date, setDate] = useState(() => nextFreeNight(now, { weeks: st.weeks, plan: st.plan, settings: st.settings }) ?? now);
  const [replacing, setReplacing] = useState(''); // the dinner to take off that night; none keeps what is there
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= now;
  const week = (valid && st.weeks[weekStart(date)]) || EMPTY_WEEK;
  const dinners = valid ? dinnersOn(date, st.weeks, st.plan) : [];
  const already = dinners.includes(recipe.id);
  const planned = plannedNights(recipe.id, st, now);
  const title = (id: string) => st.recipes.find((r) => r.id === id)?.title ?? 'Missing recipe';

  const add = () => {
    st.editDinner(date, (dinners.includes(replacing) && replacing) || undefined, { date, recipeId: recipe.id, reason: 'Your pick' });
    onClose();
  };

  return (
    <aside className="sheet" onClick={onClose}>
      <div className="picker plan-sheet" role="dialog" aria-label="Add to meal plan" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <button className="close" onClick={onClose}>Cancel</button>
        <h3>Add to meal plan</h3>
        <p><b>{recipe.title}</b></p>
        <label>Night <input type="date" autoFocus min={now} value={date} onChange={(e) => { setDate(e.target.value); setReplacing(''); }} /></label>
        {valid && <>
          {dinners.length > 0 && <p>On {dayLabel(date)}: {dinners.map(title).join(', ')}</p>}
          {week.dinnersOut.includes(date) ? <p className="dim">Eating out that night. Adding a dinner replaces this.</p>
            : week.leftovers?.[date] ? <p className="dim">Leftovers that night. Adding a dinner replaces this.</p>
            : !dinners.length && <p className="dim">Nothing planned on {dayLabel(date)} yet.</p>}
          {!week.dinnersOut.includes(date) && nobodyEating(date, week, st.settings) && <p className="dim">Nobody is home that night, so it stays off the grocery list.</p>}
          {!already && dinners.length > 0 && <label>Add it <select value={replacing} onChange={(e) => setReplacing(e.target.value)}>
            <option value="">as well</option>
            {dinners.map((id) => <option key={id} value={id}>instead of {title(id)}</option>)}
          </select></label>}
          {already && <p className="dim">This recipe is already on that night.</p>}
          {week.draft && <p className="msg">That week is a draft, so it joins the draft until you approve it.</p>}
        </>}
        <div className="actions"><button className="primary grow" disabled={!valid || already} onClick={add}>Add</button></div>
        {planned.length > 0 && <>
          <h4>Already planned</h4>
          <ul>
            {planned.map((d) => <li key={d} className="planned-night">{dayLabel(d)}
              <button onClick={() => st.editDinner(d, recipe.id)}>Remove</button></li>)}
          </ul>
        </>}
      </div>
    </aside>
  );
}
