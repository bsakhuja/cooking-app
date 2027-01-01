/** What the Home view shows, worked out from the library, the cook log and the weeks. */
import { AUTO_NOTE } from './autolog.js';
import { nobodyEating } from './eaters.js';
import { addDays, EMPTY_WEEK, isDinner, weekDates, weekStart, type Settings, type Week } from './planner.js';
import { recipeStatus } from './status.js';
import type { CookLogEntry, PlanSlot, Recipe } from './types.js';

interface Planned { weeks: Record<string, Week>; plan: PlanSlot[]; settings?: Settings }

export interface Night {
  date: string;
  recipeId?: string; // the first approved dinner
  out: boolean;
  leftovers: boolean;
  away: boolean; // nobody is eating that night
}

export function night(date: string, { weeks, plan, settings }: Planned): Night {
  const week = weeks[weekStart(date)];
  const recipeId = plan.find((s) => s.date === date && s.meal === 'dinner')?.recipeId;
  const out = !!week?.dinnersOut.includes(date);
  const away = !out && !!settings && nobodyEating(date, week ?? EMPTY_WEEK, settings);
  return { date, recipeId, out, leftovers: !recipeId && !out && !!week?.leftovers?.[date], away };
}

const empty = (n: Night) => !n.recipeId && !n.out && !n.leftovers && !n.away;

export interface Reminder {
  kind: 'draft' | 'plan';
  start: string; // Monday of the week to plan
  next: boolean; // next week rather than this one
}

/**
 * This week is asked about when nothing is left in it from today on. Next week is asked about once it has a draft
 * waiting, or from Saturday while nothing in it is approved.
 */
export function planReminder(today: string, data: Planned): Reminder | null {
  const start = weekStart(today);
  const rest = weekDates(start).filter((d) => d >= today).map((d) => night(d, data));
  const open = rest.filter((n) => !n.away); // a week away needs no reminder
  if (open.length && open.every(empty)) return { kind: data.weeks[start]?.draft?.length ? 'draft' : 'plan', start, next: false };
  const next = addDays(start, 7);
  if (data.weeks[next]?.draft?.length) return { kind: 'draft', start: next, next: true };
  const weekend = today >= addDays(start, 5);
  const ahead = weekDates(next).map((d) => night(d, data)).filter((n) => !n.away);
  return weekend && ahead.length && ahead.every((n) => !n.recipeId) ? { kind: 'plan', start: next, next: true } : null;
}

/** A repeatable shuffle: the same day gives the same order to everyone in the household. */
function order(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  // FNV alone barely separates seeds that differ in the last character.
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const shuffled = (recipes: Recipe[], seed: string) =>
  recipes.map((r) => [order(`${seed} ${r.id}`), r] as const).sort((a, b) => a[0] - b[0]).map(([, r]) => r);

interface Library { recipes: Recipe[]; log: CookLogEntry[]; plan: PlanSlot[]; settings: Settings }

/** One dinner from the library for the day, leaving out what was cooked lately. */
export function recipeOfDay(today: string, { recipes, log, settings }: Library): Recipe | undefined {
  const cutoff = addDays(today, -7 * settings.excludeWeeks);
  // Today's cooking and later planning do not count, so the pick holds all day.
  const taken = new Set(log.filter((e) => e.date >= cutoff && e.date < today).map((e) => e.recipeId));
  const dinners = recipes.filter((r) => isDinner(r, settings));
  const fresh = dinners.filter((r) => !taken.has(r.id));
  return shuffled(fresh.length ? fresh : dinners, today)[0];
}

/** Dinners never cooked or planned. `turn` moves on to the next few. */
export function somethingNew(today: string, turn: number, count: number, { recipes, log, plan, settings }: Library, skip?: string): Recipe[] {
  const never = recipes.filter((r) => r.id !== skip && isDinner(r, settings) && recipeStatus(r, log, plan) === 'not-cooked');
  const all = shuffled(never, `new ${today}`);
  if (all.length <= count) return all;
  return Array.from({ length: count }, (_, i) => all[(turn * count + i) % all.length]);
}

/** How long a cook waits on Home for a rating. */
export const RATE_DAYS = 14;

/** Recent cooks nobody has rated, newest first, one per recipe. */
export function toRate(today: string, log: CookLogEntry[], recipes: Recipe[], dismissed: string[] = []) {
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const from = addDays(today, -RATE_DAYS);
  const seen = new Set<string>();
  return [...log]
    .sort((a, b) => b.date.localeCompare(a.date))
    .flatMap((entry) => {
      // Only the latest cook of a recipe counts: rating that one settles the earlier ones.
      if (entry.date > today || seen.has(entry.recipeId)) return [];
      seen.add(entry.recipeId);
      const recipe = byId.get(entry.recipeId);
      const waiting = recipe && entry.date >= from && !Object.keys(entry.ratings).length && !dismissed.includes(entry.id);
      return waiting ? [{ entry, recipe }] : [];
    });
}

/** A note to keep when a rating replaces an entry: the meal plan's own marker is dropped. */
export const keptNote = (entry: CookLogEntry) => (entry.notes === AUTO_NOTE ? undefined : entry.notes);

/** The first night from today, within a week, with nothing on it in the plan or a draft. */
export function nextFreeNight(today: string, data: Planned): string | undefined {
  return Array.from({ length: 7 }, (_, i) => addDays(today, i)).find((date) =>
    empty(night(date, data)) && !data.weeks[weekStart(date)]?.draft?.some((s) => s.date === date));
}
