import { useState } from 'react';
import { GettingStarted } from './GettingStarted';
import { night, nextFreeNight, planReminder, recipeOfDay, somethingNew, toRate, type Reminder } from './core/home';
import { addDays, draftWeek, EMPTY_WEEK, weekDates, weekStart } from './core/planner';
import { recipeStatus, stars } from './core/status';
import type { Recipe } from './core/types';
import { upcomingDinners } from './core/upcoming';
import type { Rating } from './History';
import { today, type Store } from './store';
import { Thumb } from './ui';
import { UpcomingDinners } from './Upcoming';

// What was waved away is remembered on this device only.
const DISMISSED = 'home.ratingsSkipped';
const LATER = 'home.planLater';
const read = (key: string) => { try { return localStorage.getItem(key) ?? ''; } catch { return ''; } };
const write = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* it just comes back */ } };
const skipped = () => read(DISMISSED).split(',').filter(Boolean);
export const dismissRating = (id: string) => write(DISMISSED, [...skipped(), id].slice(-50).join(','));

const day = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...options });
const weekday = (date: string) => day(date, { weekday: 'short' });
const range = (start: string) => `${day(start, { month: 'short', day: 'numeric' })} to ${day(addDays(start, 6), { month: 'short', day: 'numeric' })}`;
const greeting = (hour: number) => (hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');

export function HomeView({ st, onOpen, onCook, onRate, onWeek, onAdd, onSettings }: {
  st: Store;
  onOpen: (r: Recipe) => void;
  onCook: (r: Recipe) => void;
  onRate: (rating: Rating) => void;
  onWeek: (start: string) => void;
  onAdd: () => void;
  onSettings: () => void;
}) {
  const now = today();
  const [later, setLater] = useState(() => read(LATER));
  const [turn, setTurn] = useState(0);
  const data = { weeks: st.weeks, plan: st.plan, settings: st.settings };
  const monday = weekStart(now);
  const reminder = planReminder(now, data);
  const upcoming = upcomingDinners(st.plan, st.recipes, now);
  const byId = new Map(st.recipes.map((r) => [r.id, r]));
  const daily = recipeOfDay(now, st);
  const fresh = somethingNew(now, turn, 3, st, daily?.id);
  const unrated = toRate(now, st.log, st.recipes, skipped()).slice(0, 3);

  /** Drafts what is left of the week, keeping the dinners already behind us. */
  const draft = (start: string) => {
    const week = st.weeks[start] ?? EMPTY_WEEK;
    const past = weekDates(start).filter((d) => d < now);
    const kept = st.plan.filter((s) => s.meal === 'dinner' && past.includes(s.date)).map((s) => ({ date: s.date, recipeId: s.recipeId, reason: '' }));
    const settings = { ...st.settings, nightsPerWeek: Math.max(0, st.settings.nightsPerWeek - kept.length) };
    const added = draftWeek({
      start, recipes: st.recipes.filter((r) => !kept.some((k) => k.recipeId === r.id)), log: st.log, plan: st.plan, settings,
      week: { ...week, dinnersOut: [...week.dinnersOut, ...past] },
    });
    st.saveWeek(start, { ...week, draft: [...kept, ...added] });
    onWeek(start);
  };

  return (
    <section className="home">
      <header>
        <small>{day(now, { weekday: 'long', month: 'long', day: 'numeric' })}</small>
        <h1>{greeting(new Date().getHours())}</h1>
      </header>
      {st.settings.gettingStarted && <GettingStarted st={st} onAdd={onAdd} onSettings={onSettings}
        onPlan={() => draft(monday)} />}
      {!st.recipes.length && !st.settings.gettingStarted && (
        <div className="remind">
          <h2>Start your library</h2>
          <p>Add a recipe and it shows up here.</p>
          <div className="actions"><button className="primary" onClick={onAdd}>Add recipe</button></div>
        </div>
      )}
      <div className="home-main">
        {upcoming.length > 0 && <UpcomingDinners dinners={upcoming} today={now} photos={st.photos} onOpen={onOpen} onCook={onCook} />}
        <section className="glance">
          <div className="home-head"><h2>This week</h2><button className="link" onClick={() => onWeek(monday)}>Open week</button></div>
          <div className="glance-days">
            {weekDates(monday).map((date) => {
              const n = night(date, data);
              const r = n.recipeId ? byId.get(n.recipeId) : undefined;
              const what = r?.title ?? (n.out ? 'Eating out' : n.leftovers ? 'Leftovers' : n.away ? 'Nobody home' : 'Nothing planned');
              return (
                <button key={date} className={date === now ? 'today' : date < now ? 'past' : ''} aria-label={`${weekday(date)}: ${what}`}
                  title={what} onClick={() => (r ? onOpen(r) : onWeek(monday))}>
                  <span>{weekday(date)}</span>
                  {r ? <Thumb store={st.photos} id={r.id} title={r.title} count={r.photoCount} />
                    : <span className="gap">{n.out ? 'Out' : n.leftovers ? '↺' : n.away || date < now ? '–' : '+'}</span>}
                  <span>{Number(date.slice(8))}</span>
                </button>
              );
            })}
          </div>
        </section>
        {fresh.length > 0 && (
          <section className="fresh">
            <div className="home-head"><h2>Try something new</h2><button className="link refresh" aria-label="Show other recipes" title="Show other recipes" onClick={() => setTurn(turn + 1)}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 12a8 8 0 1 1-2.34-5.66" /><path d="M20 4v5h-5" />
              </svg>
            </button></div>
            <div className="tiles">
              {fresh.map((r) => (
                <button key={r.id} onClick={() => onOpen(r)}>
                  <Thumb store={st.photos} id={r.id} title={r.title} count={r.photoCount} />
                  <b>{r.title}</b>
                  {r.totalMinutes && <small>{r.totalMinutes} min</small>}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
      <div className="home-side">
        {reminder && !(reminder.next && later === now) && st.recipes.length > 0 && !st.settings.gettingStarted &&
          <Remind reminder={reminder} onDraft={() => draft(reminder.start)} onWeek={() => onWeek(reminder.start)}
            onLater={() => { write(LATER, now); setLater(now); }} />}
        {daily && <Daily key={daily.id} st={st} recipe={daily} onOpen={onOpen} />}
        {unrated.length > 0 && (
          <section className="unrated">
            <h2>Still to rate</h2>
            <ul>
              {unrated.map(({ entry, recipe }) => (
                <li key={entry.id}>
                  <button className="pic-button" aria-label={`Open ${recipe.title}`} onClick={() => onOpen(recipe)}>
                    <Thumb store={st.photos} id={recipe.id} title={recipe.title} count={recipe.photoCount} />
                  </button>
                  <div>
                    <b>{recipe.title}</b>
                    <small>Cooked {entry.date === now ? 'today' : day(entry.date, { weekday: 'long', month: 'short', day: 'numeric' })}</small>
                    <span className="stars">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button key={n} aria-label={`Rate ${recipe.title} ${n} of 5`}
                          onClick={() => onRate({ recipe, cooked: true, entry, preset: st.people.length === 1 ? { [st.people[0]]: n } : undefined })}>☆</button>
                      ))}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </section>
  );
}

function Remind({ reminder, onDraft, onWeek, onLater }: { reminder: Reminder; onDraft: () => void; onWeek: () => void; onLater: () => void }) {
  const { kind, next, start } = reminder;
  return (
    <div className="remind">
      <h2>{next ? 'Plan next week' : 'Plan your week'}</h2>
      <p>{kind === 'draft' ? `${range(start)} has a draft waiting. Look it over and approve it.` : `Nothing is planned for ${range(start)}.`}</p>
      <div className="actions">
        <button className="primary" onClick={kind === 'draft' ? onWeek : onDraft}>{kind === 'draft' ? 'Review draft' : 'Plan my week'}</button>
        {kind === 'plan' && <button onClick={onWeek}>I’ll pick myself</button>}
        {next && <button onClick={onLater}>Later</button>}
      </div>
    </div>
  );
}

function Daily({ st, recipe, onOpen }: { st: Store; recipe: Recipe; onOpen: (r: Recipe) => void }) {
  const now = today();
  const planned = st.plan.filter((s) => s.recipeId === recipe.id && s.date >= now).map((s) => s.date).sort()[0];
  const drafted = Object.values(st.weeks).flatMap((w) => w.draft ?? []).find((s) => s.recipeId === recipe.id && s.date >= now)?.date;
  const free = nextFreeNight(now, { weeks: st.weeks, plan: st.plan });
  const rated = stars(recipe, st.log);
  const history = recipeStatus(recipe, st.log, st.plan) !== 'cooked' ? 'never cooked' : rated ? `rated ★ ${rated}` : 'made before';
  return (
    <section className="daily">
      <h2>Recipe of the day</h2>
      <div>
        <button className="pic-button" aria-label={`Open ${recipe.title}`} onClick={() => onOpen(recipe)}>
          <Thumb store={st.photos} id={recipe.id} title={recipe.title} count={recipe.photoCount} large />
        </button>
        <b>{recipe.title}</b>
        <small>{[recipe.totalMinutes && `${recipe.totalMinutes} min`, history].filter(Boolean).join(' · ')}</small>
        <div className="actions">
          <button className="primary" onClick={() => onOpen(recipe)}>View recipe</button>
          {planned ? <button disabled>On {weekday(planned)}’s plan</button>
            : drafted ? <button disabled>In {weekday(drafted)}’s draft</button>
            : free && <button onClick={() => st.editDinner(free, undefined, { date: free, recipeId: recipe.id, reason: 'Recipe of the day' })}>Add to {free === now ? 'tonight' : weekday(free)}</button>}
        </div>
      </div>
    </section>
  );
}
