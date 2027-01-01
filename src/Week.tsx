import { useState } from 'react';
import { DinnerPicker } from './DinnerPicker';
import { AwaySheet } from './Away';
import { People } from './Household';
import { GuestSheet } from './Guests';
import { isAway, isIn, nobodyEating, roster, withAbsent } from './core/eaters';
import { eatingOn, likedBy, likeNote } from './core/likes';
import { conflicts, extraPeople, guestsAt, settingsFor, withGuests } from './core/guests';
import { automaticScale, chosenScale, eating, portions, withScale } from './core/servings';
import { currentLeftover, leftoverSources, type Leftover } from './core/leftovers';
import { addDays, draftWeek, EMPTY_WEEK, suggest, swapSlot, weekDates, weekStart, withLeftover, type PlanInput } from './core/planner';
import type { Recipe } from './core/types';
import { today, type Store } from './store';
import { Thumb } from './ui';

const round = (n: number) => Math.round(n * 100) / 100;
const SCALES = [0.5, 1, 1.5, 2, 2.5, 3, 4];

const label = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

export function WeekView({ st, onOpen, from }: { st: Store; onOpen: (r: Recipe) => void; from?: string }) {
  const [start, setStart] = useState(() => from ?? weekStart(today()));
  const [picking, setPicking] = useState<{ date: string; from?: string } | null>(null);
  const [leftoverDay, setLeftoverDay] = useState<string | null>(null);
  const [guestDay, setGuestDay] = useState<string | null>(null);
  const [household, setHousehold] = useState<'away' | 'people' | null>(null); // fixed when opened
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
  const setScale = (date: string, id: string, factor?: number) => st.saveWeek(start, withScale(week, date, id, factor));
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
      <button className="link household-link" onClick={() => setHousehold(roster(st.settings).length ? 'away' : 'people')}>{roster(st.settings).length ? 'Someone away?' : 'Set who eats here'}</button>
      {week.draft && <p className="msg">Draft. Nothing changes until you approve it.</p>}
      <ul className="days">
        {dates.map((date) => {
          const here = slots.filter((s) => s.date === date);
          const out = week.dinnersOut.includes(date);
          const chosen = !here.length && !out ? week.leftovers?.[date] : undefined;
          const source = chosen && currentLeftover(chosen, st.weeks, st.plan);
          const leftovers = !here.length && !out && !chosen ? last : undefined;
          const night = week.guestNights?.[date];
          const guests = extraPeople(night, st.settings);
          const from = source?.recipeId ? byId.get(source.recipeId) : undefined;
          const supply = from && portions(source!.from, from, st.weeks, st.plan, st.settings);
          const nobody = !out && nobodyEating(date, week, st.settings);
          return (
            <li key={date}>
              <small className="date">{label(date)}</small>
              {!out && (
                <div className="who" role="group" aria-label={`Who's eating on ${label(date)}`}>
                  {roster(st.settings).map((e) => {
                    const away = isAway(e, date);
                    const eats = isIn(e, date, week);
                    return <button key={e.id} type="button" aria-pressed={eats} disabled={away} title={away ? `${e.name} is away` : eats ? `${e.name} is eating` : `${e.name} is not eating`}
                      onClick={() => st.saveWeek(start, withAbsent(week, date, e.id, eats))}>{e.name}{away && ' · away'}</button>;
                  })}
                  {guestsAt(night, st.settings).map((g) => (
                    <button key={g.id} type="button" className="guest-chip" aria-label={`Remove guest ${g.name}`} title={`${g.name} is a guest. Tap to remove.`}
                      onClick={() => st.saveWeek(start, withGuests(week, date, { ids: night!.ids.filter((id) => id !== g.id), others: night!.others }))}>{g.name} ×</button>
                  ))}
                  {!!night?.others && <button type="button" className="guest-chip" aria-label={`Change guests on ${label(date)}`} onClick={() => setGuestDay(date)}>
                    +{night.others} {night.others === 1 ? 'guest' : 'guests'}</button>}
                  <button type="button" className="add-chip" aria-label={`Add guests on ${label(date)}`} onClick={() => setGuestDay(date)}>+ Guest</button>
                </div>
              )}
              {nobody && <span className="dim">Nobody home{here.length ? ', so this is left off the grocery list' : ''}</span>}
              {!out && guests > 0 && <span className="with">Cooking for {round(eating(date, st.weeks, st.settings))}</span>}
              {here.map((s) => {
                const r = byId.get(s.recipeId);
                if (r) last = r.title;
                const p = r && portions(date, r, st.weeks, st.plan, st.settings);
                const auto = r && automaticScale(date, r, st.weeks, st.settings);
                const chosen = chosenScale(date, s.recipeId, st.weeks);
                return (
                  <div key={s.recipeId} className="slot">
                    <button className="dish" onClick={() => r && onOpen(r)}>
                      <Thumb store={st.photos} id={s.recipeId} title={r?.title ?? '?'} count={r?.photoCount} />
                      <span><b>{r?.title ?? 'Missing recipe'}</b>{s.reason && <small>{s.reason}</small>}</span>
                    </button>
                    {r && !out && likedBy(r, eatingOn(date, week, st.settings), st.settings).length > 0 && !s.reason.includes(' like') &&
                      <small className="likes">♥ {likeNote(likedBy(r, eatingOn(date, week, st.settings), st.settings))}</small>}
                    {r && !out && conflicts(r, guestsAt(night, st.settings)).map((c) => <small key={c} className="conflict">⚠ {c}</small>)}
                    {p?.check && !nobody && <small className="dim">{p.makes === undefined
                      ? 'No serving count, so there is no telling if it is enough.'
                      : `Makes ${round(p.makes)} · ${round(p.eating)} eating${p.leftovers.length ? `, ${round(p.needed)} with leftovers` : ''}`}</small>}
                    {p?.short && !nobody && <small className="conflict">⚠ May not be enough{p.leftovers.length ? ' for the leftovers' : ''}.{' '}
                      <button className="link" onClick={() => setScale(date, s.recipeId, p.enough)}>Scale to {p.enough}×</button></small>}
                    <div className="slot-actions">
                      {p && <select aria-label={`Scale ${r!.title}`} value={chosen ?? ''} onChange={(e) => setScale(date, s.recipeId, Number(e.target.value) || undefined)}>
                        <option value="">Scale: auto ({round(auto!)}×)</option>
                        {[...new Set([...SCALES, ...(chosen ? [chosen] : [])])].sort((a, b) => a - b).map((f) => <option key={f} value={f}>Scale: {round(f)}×</option>)}
                      </select>}
                      <button onClick={() => setPicking({ date, from: s.recipeId })}>Change</button>
                      <button onClick={() => st.editDinner(date, s.recipeId)}>Remove</button>
                      {week.draft && <button onClick={() => never(date, s.recipeId)}>Not a dinner</button>}
                    </div>
                  </div>
                );
              })}
              {leftovers && !nobody && <span className="dim">Leftovers: {leftovers}</span>}
              {out && <span className="dim">Eating out</span>}
              {chosen && (
                <div className="slot">
                  <b>Leftovers{source && (source.recipeId ? `: ${what(source)}` : ' from eating out')}</b>
                  {source && <small className="dim">From {label(source.from)}</small>}
                  {supply?.short && <small className="conflict">⚠ May not be enough: it makes {round(supply.makes!)} and {round(supply.needed)} are eating.{' '}
                    <button className="link" onClick={() => {
                      // The dinner can sit in an earlier week than the one on screen.
                      const monday = weekStart(source!.from);
                      st.saveWeek(monday, withScale(st.weeks[monday] ?? EMPTY_WEEK, source!.from, source!.recipeId!, supply.enough));
                    }}>Scale it to {supply.enough}×</button></small>}
                  <div className="slot-actions">
                    <button onClick={() => setLeftoverDay(date)}>Change</button>
                    <button onClick={() => setLeftover(date)}>Remove</button>
                  </div>
                </div>
              )}
              <button className={here.length || chosen ? 'add-dinner more' : 'add-dinner'} aria-label={`Add a dinner on ${label(date)}`} onClick={() => setPicking({ date })}>{here.length ? '+ Add another' : chosen ? '+ Add dinner instead' : '+ Add dinner'}</button>
              {!here.length && !out && !chosen && <button className="add-dinner" aria-label={`Leftovers on ${label(date)}`} onClick={() => setLeftoverDay(date)}>Leftovers</button>}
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
      {household === 'away' && <AwaySheet st={st} onClose={() => setHousehold(null)} />}
      {household === 'people' && (
        <aside className="sheet" onClick={() => setHousehold(null)}>
          <div className="picker" role="dialog" aria-label="Who eats here" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && setHousehold(null)}>
            <button className="close" autoFocus onClick={() => setHousehold(null)}>Done</button>
            <h3>Who eats here</h3>
            <People st={st} />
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
          likers={eatingOn(picking.date, week, st.settings)}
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
