import { useState } from 'react';
import { DinnerPicker } from './DinnerPicker';
import { addDays, draftWeek, EMPTY_WEEK, suggest, swapSlot, weekDates, weekStart, type PlanInput } from './core/planner';
import type { Recipe } from './core/types';
import { today, type Store } from './store';
import { Thumb } from './ui';

const label = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

export function WeekView({ st, onOpen }: { st: Store; onOpen: (r: Recipe) => void }) {
  const [start, setStart] = useState(() => weekStart(today()));
  const [picking, setPicking] = useState<{ date: string; from?: string } | null>(null);
  const week = st.weeks[start] ?? EMPTY_WEEK;
  const byId = new Map(st.recipes.map((r) => [r.id, r]));
  const dates = weekDates(start);
  const input: PlanInput = { start, recipes: st.recipes, log: st.log, plan: st.plan, settings: st.settings, week };
  const approved = st.plan.filter((s) => s.meal === 'dinner' && dates.includes(s.date));
  const slots = week.draft ?? approved.map((s) => ({ date: s.date, recipeId: s.recipeId, reason: '' }));

  const toggleOut = (date: string) => {
    const out = week.dinnersOut.includes(date);
    st.saveWeek(start, {
      ...week,
      dinnersOut: out ? week.dinnersOut.filter((d) => d !== date) : [...week.dinnersOut, date],
      draft: week.draft && (out ? week.draft : week.draft.filter((s) => s.date !== date)),
    });
  };
  const never = (date: string, id: string) => {
    const settings = { ...st.settings, notDinner: [...st.settings.notDinner, id] };
    st.saveSettings(settings);
    st.saveWeek(start, { ...week, draft: swapSlot({ ...input, settings }, week.draft!, date, id).filter((s) => s.recipeId !== id) });
  };

  let last: string | undefined; // title of the most recent dinner, for leftover nights
  return (
    <section className="week">
      <div className="weeknav">
        <button aria-label="Previous week" onClick={() => setStart(addDays(start, -7))}>‹</button>
        <b>Week of {label(start)}</b>
        <button aria-label="Next week" onClick={() => setStart(addDays(start, 7))}>›</button>
      </div>
      <input key={start} className="guests" placeholder="Guests this week" defaultValue={week.guests}
        onBlur={(e) => e.target.value !== week.guests && st.saveWeek(start, { ...week, guests: e.target.value })} />
      {week.draft && <p className="msg">Draft. Nothing changes until you approve it.</p>}
      <ul className="days">
        {dates.map((date) => {
          const here = slots.filter((s) => s.date === date);
          const out = week.dinnersOut.includes(date);
          const leftovers = !here.length && !out ? last : undefined;
          return (
            <li key={date}>
              <small className="date">{label(date)}</small>
              {here.map((s) => {
                const r = byId.get(s.recipeId);
                if (r) last = r.title;
                return (
                  <div key={s.recipeId} className="slot">
                    <button className="dish" onClick={() => r && onOpen(r)}>
                      <Thumb store={st.photos} id={s.recipeId} title={r?.title ?? '?'} count={r?.photoCount} />
                      <span><b>{r?.title ?? 'Missing recipe'}</b>{s.reason && <small>{s.reason}</small>}</span>
                    </button>
                    <div className="slot-actions">
                      <button onClick={() => setPicking({ date, from: s.recipeId })}>Change</button>
                      <button onClick={() => st.editDinner(date, s.recipeId)}>Remove</button>
                      {week.draft && <button onClick={() => never(date, s.recipeId)}>Not a dinner</button>}
                    </div>
                  </div>
                );
              })}
              {leftovers && <span className="dim">Leftovers: {leftovers}</span>}
              {out && <span className="dim">Eating out</span>}
              <button className={here.length ? 'add-dinner more' : 'add-dinner'} aria-label={`Add a dinner on ${label(date)}`} onClick={() => setPicking({ date })}>{here.length ? '+ Add another' : '+ Add dinner'}</button>
              <label className="out"><input type="checkbox" checked={out} onChange={() => toggleOut(date)} /> out</label>
            </li>
          );
        })}
      </ul>
      <div className="actions">
        {week.draft ? <>
          <button className="primary grow" onClick={() => st.approveWeek(start)}>Approve week</button>
          <button onClick={() => st.saveWeek(start, { ...week, draft: draftWeek(input) })}>Redraft</button>
          <button onClick={() => st.saveWeek(start, { ...week, draft: null })}>Discard</button>
        </> : <button className="primary grow" onClick={() => st.saveWeek(start, { ...week, draft: draftWeek(input) })}>{approved.length ? 'Draft again' : 'Draft this week'}</button>}
      </div>
      {picking && (
        <DinnerPicker
          title={`${picking.from ? 'Change' : 'Add'} dinner, ${label(picking.date)}`}
          st={st}
          onDay={new Set(slots.filter((s) => s.date === picking.date).map((s) => s.recipeId))}
          planned={new Map(slots.map((s) => [s.recipeId, label(s.date)]))}
          suggestion={() => suggest(input, slots, picking.date, picking.from)}
          onPick={(recipeId, reason) => { st.editDinner(picking.date, picking.from, { date: picking.date, recipeId, reason }); setPicking(null); }}
          onClose={() => setPicking(null)}
        />
      )}
    </section>
  );
}
