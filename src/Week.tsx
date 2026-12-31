import { useState } from 'react';
import { DinnerPicker } from './DinnerPicker';
import { GuestSheet } from './Guests';
import { conflicts, guestLabel, guestsAt, settingsFor } from './core/guests';
import { currentLeftover, leftoverSources, type Leftover } from './core/leftovers';
import { addDays, draftWeek, EMPTY_WEEK, suggest, swapSlot, weekDates, weekStart, withLeftover, type PlanInput } from './core/planner';
import type { Recipe } from './core/types';
import { today, type Store } from './store';
import { Thumb } from './ui';

const label = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

export function WeekView({ st, onOpen }: { st: Store; onOpen: (r: Recipe) => void }) {
  const [start, setStart] = useState(() => weekStart(today()));
  const [picking, setPicking] = useState<{ date: string; from?: string } | null>(null);
  const [leftoverDay, setLeftoverDay] = useState<string | null>(null);
  const [guestDay, setGuestDay] = useState<string | null>(null);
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
      leftovers: out ? week.leftovers : withLeftover(week, date).leftovers,
    });
  };
  const never = (date: string, id: string) => {
    const settings = { ...st.settings, notDinner: [...st.settings.notDinner, id] };
    st.saveSettings(settings);
    st.saveWeek(start, { ...week, draft: swapSlot({ ...input, settings }, week.draft!, date, id).filter((s) => s.recipeId !== id) });
  };

  const setLeftover = (date: string, leftover?: Leftover) => {
    st.saveWeek(start, withLeftover(week, date, leftover));
    setLeftoverDay(null);
  };
  const what = (l: Leftover) => (l.recipeId ? byId.get(l.recipeId)?.title ?? 'Missing recipe' : 'Eating out');

  let last: string | undefined; // title of the most recent dinner, for leftover nights
  return (
    <section className="week">
      <div className="weeknav">
        <button aria-label="Previous week" onClick={() => setStart(addDays(start, -7))}>‹</button>
        <b>Week of {label(start)}</b>
        <button aria-label="Next week" onClick={() => setStart(addDays(start, 7))}>›</button>
      </div>
      {week.guests && <input key={start} className="guests" aria-label="Guest note for this week" defaultValue={week.guests}
        onBlur={(e) => e.target.value !== week.guests && st.saveWeek(start, { ...week, guests: e.target.value })} />}
      {week.draft && <p className="msg">Draft. Nothing changes until you approve it.</p>}
      <ul className="days">
        {dates.map((date) => {
          const here = slots.filter((s) => s.date === date);
          const out = week.dinnersOut.includes(date);
          const chosen = !here.length && !out ? week.leftovers?.[date] : undefined;
          const source = chosen && currentLeftover(chosen, st.weeks, st.plan);
          const leftovers = !here.length && !out && !chosen ? last : undefined;
          const night = week.guestNights?.[date];
          const coming = out ? '' : guestLabel(night, st.settings);
          return (
            <li key={date}>
              <small className="date">{label(date)}</small>
              {coming && <span className="with">With {coming}</span>}
              {here.map((s) => {
                const r = byId.get(s.recipeId);
                if (r) last = r.title;
                return (
                  <div key={s.recipeId} className="slot">
                    <button className="dish" onClick={() => r && onOpen(r)}>
                      <Thumb store={st.photos} id={s.recipeId} title={r?.title ?? '?'} count={r?.photoCount} />
                      <span><b>{r?.title ?? 'Missing recipe'}</b>{s.reason && <small>{s.reason}</small>}</span>
                    </button>
                    {r && !out && conflicts(r, guestsAt(night, st.settings)).map((c) => <small key={c} className="conflict">⚠ {c}</small>)}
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
              {chosen && (
                <div className="slot">
                  <b>Leftovers{source && (source.recipeId ? `: ${what(source)}` : ' from eating out')}</b>
                  {source && <small className="dim">From {label(source.from)}</small>}
                  <div className="slot-actions">
                    <button onClick={() => setLeftoverDay(date)}>Change</button>
                    <button onClick={() => setLeftover(date)}>Remove</button>
                  </div>
                </div>
              )}
              <button className={here.length || chosen ? 'add-dinner more' : 'add-dinner'} aria-label={`Add a dinner on ${label(date)}`} onClick={() => setPicking({ date })}>{here.length ? '+ Add another' : chosen ? '+ Add dinner instead' : '+ Add dinner'}</button>
              {!here.length && !out && !chosen && <button className="add-dinner" aria-label={`Leftovers on ${label(date)}`} onClick={() => setLeftoverDay(date)}>Leftovers</button>}
              {!out && <button className="add-dinner more" aria-label={`Guests on ${label(date)}`} onClick={() => setGuestDay(date)}>Guests</button>}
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
      {leftoverDay && (
        <aside className="sheet" onClick={() => setLeftoverDay(null)}>
          <div className="picker" role="dialog" aria-label={`Leftovers on ${label(leftoverDay)}`} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && setLeftoverDay(null)}>
            <button className="close" autoFocus onClick={() => setLeftoverDay(null)}>Cancel</button>
            <h3>Leftovers on {label(leftoverDay)}</h3>
            <p className="dim">Which meal are they from?</p>
            <ul>
              {leftoverSources(leftoverDay, st.weeks, st.plan).map((l) => (
                <li key={`${l.from}|${l.recipeId}`}>
                  <button className="dish" onClick={() => setLeftover(leftoverDay, l)}>
                    {l.recipeId && <Thumb store={st.photos} id={l.recipeId} title={what(l)} count={byId.get(l.recipeId)?.photoCount} />}
                    <span><b>{what(l)}</b><small>{label(l.from)}</small></span>
                  </button>
                </li>
              ))}
            </ul>
            {!leftoverSources(leftoverDay, st.weeks, st.plan).length && <p className="dim">Nothing in the seven days before. Add a dinner there, or mark that night as out.</p>}
          </div>
        </aside>
      )}
      {guestDay && <GuestSheet title={`Guests, ${label(guestDay)}`} st={st} start={start} date={guestDay} onClose={() => setGuestDay(null)} />}
      {picking && (
        <DinnerPicker
          title={`${picking.from ? 'Change' : 'Add'} dinner, ${label(picking.date)}`}
          st={st}
          guests={guestsAt(week.guestNights?.[picking.date], st.settings)}
          avoid={settingsFor(picking.date, st.settings, week).avoid}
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
