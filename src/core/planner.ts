/**
 * Rule-based weekly planner. It needs no AI service: it drafts a week from the library, the cook log and the
 * household settings. An AI planner can later produce the same DraftSlot[] and reuse draft/approve unchanged.
 */
import { recipeStatus, stars as starsFor } from './status.js';
import { allTags, type TagRules } from './tags.js';
import type { CookLogEntry, PlanSlot, Recipe } from './types.js';
import { settingsFor, type Guest, type GuestNight } from './guests.js';
import { nobodyEating, type Eater } from './eaters.js';
import { eatingOn, likedBy, likeNote, type Liked } from './likes.js';

export interface Settings {
  nightsPerWeek: number; // cooking nights; the others are leftovers
  newPerWeek: number;
  excludeWeeks: number; // do not repeat anything cooked this recently
  proteins: string[];
  avoid: string[]; // words that rule a recipe out; a text match, not a dietary guarantee
  location: string;
  notDinner: string[]; // recipe ids the user marked as never a dinner
  servings?: number; // portions to cook per dinner; the grocery list scales to this, unset means as written
  guests?: Guest[]; // saved guest profiles
  people?: number; // eating at home, to check there is enough; unset means 2
  eaters?: Eater[]; // the household list; when set it replaces `people`
  tagRules?: TagRules; // automatic tags turned off, renamed or removed
  staples?: string[]; // pantry items the grocery list hides; unset means the defaults
  autoLog?: boolean; // mark planned dinners cooked once their day passes; unset means on
  gettingStarted?: boolean; // set when a household is created; shows the first steps on Home until hidden
  autoLoggedThrough?: string; // last day auto-logging has handled, YYYY-MM-DD
}

export const DEFAULT_SETTINGS: Settings = {
  nightsPerWeek: 4, newPerWeek: 1, excludeWeeks: 4, proteins: [], avoid: [], location: '', notDinner: [],
};

export interface DraftSlot { date: string; recipeId: string; reason: string }
export interface Week {
  guests: string;
  dinnersOut: string[];
  draft: DraftSlot[] | null;
  leftovers?: Record<string, { from: string; recipeId?: string }>; // by the day that eats them
  guestNights?: Record<string, GuestNight>; // by date
  scales?: Record<string, number>; // chosen per dinner, by "date|recipeId"
  absent?: Record<string, string[]>; // by date, household eaters left out that night
}
export const EMPTY_WEEK: Week = { guests: '', dinnersOut: [], draft: null };

const iso = (d: Date) => d.toISOString().slice(0, 10);
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
/** Monday of the week containing the date. */
export const weekStart = (date: string) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
export const weekDates = (start: string) => Array.from({ length: 7 }, (_, i) => addDays(start, i));

const localToday = () => new Date().toLocaleDateString('en-CA'); // UTC on the server

/**
 * Dinners planned before this week that were never cooked, oldest first. A dinner dated today or later is
 * still ahead, so drafting next week on a Saturday leaves this weekend alone.
 */
export function carryOver(start: string, plan: PlanSlot[], log: CookLogEntry[], today = localToday()): string[] {
  const unmade = plan
    .filter((s) => s.date < start && s.date < today && !log.some((e) => e.recipeId === s.recipeId && e.date >= s.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  return [...new Set(unmade.map((s) => s.recipeId))];
}

const OTHER_COURSES = ['dessert', 'breakfast', 'side', 'beverage', 'bread'];
// Only when the title ends with the word and has no "with"/"in": "Banana Bread" is out, "Shrimp in Garlic Sauce" stays.
const NOT_A_MEAL = /\b(cake|cupcake|cookie|brownie|blondie|frosting|icing|ice cream|sorbet|muffin|smoothie|cocktail|granola|scone|pancake|waffle|pudding|pie|tart|crumble|cobbler|bread|biscuit|sauce|dressing|dip|jam|syrup|vinaigrette|crust|dough)s?$/i;
const SAVORY = /pot pie|shepherd|fish cake|crab cake|salmon cake|tomato tart|savou?ry/i;

export const recipeText = (r: Recipe) => `${r.title} ${r.tags.join(' ')} ${r.ingredients.map((i) => i.name).join(' ')}`.toLowerCase();
export const hasWord = (haystack: string, word: string) =>
  new RegExp(`\\b${word.trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(haystack);

export function isDinner(r: Recipe, s: Settings): boolean {
  if (s.notDinner.includes(r.id) || !r.ingredients.length) return false;
  if (r.tags.some((t) => OTHER_COURSES.includes(t.toLowerCase()))) return false;
  const title = r.title.trim();
  if (NOT_A_MEAL.test(title) && !SAVORY.test(title) && !/\b(with|in)\b/i.test(title)) return false;
  const all = recipeText(r);
  return !s.avoid.some((w) => w.trim() && hasWord(all, w));
}

const season = (date: string) => ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'fall', 'fall', 'fall', 'winter'][Number(date.slice(5, 7)) - 1];

/** The household protein this recipe is built around, preferring what the title says. */
function proteinOf(r: Recipe, s: Settings): string | undefined {
  const named = s.proteins.filter((p) => p.trim());
  return named.find((p) => hasWord(r.title.toLowerCase(), p)) ?? named.find((p) => hasWord(recipeText(r), p));
}

export interface PlanInput {
  start: string;
  recipes: Recipe[];
  log: CookLogEntry[];
  plan: PlanSlot[];
  settings: Settings;
  week: Week;
  random?: () => number;
  today?: string;
}

interface Candidate { recipe: Recipe; isNew: boolean; protein?: string; score: number; reason: string }

function candidates(input: PlanInput, taken: Set<string>): Candidate[] {
  const { start, recipes, log, plan, settings, random = Math.random } = input;
  const cutoff = addDays(start, -7 * settings.excludeWeeks);
  const recent = new Set(log.filter((e) => e.date >= cutoff).map((e) => e.recipeId));
  const now = season(start);
  return recipes
    .filter((r) => !taken.has(r.id) && !recent.has(r.id) && isDinner(r, settings))
    .flatMap((r) => {
      const isNew = recipeStatus(r, log, plan) !== 'cooked';
      const stars = starsFor(r, log);
      if (!isNew && stars !== undefined && stars < 3) return [];
      const protein = proteinOf(r, settings);
      const inSeason = allTags(r, settings.tagRules).some((t) => t.toLowerCase() === now);
      // Source priority from the spec: NYT Cooking, then saved, then new ideas.
      const score = (protein ? 3 : 0) + (inSeason ? 2 : 0) + (stars ?? 0) + (r.favorite ? 2 : 0) +
        (r.sourceType === 'nyt' ? 1 : r.sourceType === 'saved' ? 0.5 : 0) + random() * 4;
      const reason = [
        isNew ? 'New to you' : stars ? `Made before, rated ${stars}` : 'Made before',
        protein, inSeason ? `good in ${now}` : undefined,
      ].filter(Boolean).join(' · ');
      return [{ recipe: r, isNew, protein, score, reason }];
    });
}

/** Best candidate of the wanted kind (falling back to the other), penalising a repeated protein. */
function pick(pool: Candidate[], wantNew: boolean, proteins: (string | undefined)[], bonus: (c: Candidate) => number = () => 0): Candidate | undefined {
  const value = (c: Candidate) => c.score + bonus(c) - 4 * proteins.filter((p) => p && p === c.protein).length;
  const kind = pool.filter((c) => c.isNew === wantNew);
  return (kind.length ? kind : pool).reduce<Candidate | undefined>((best, c) => (!best || value(c) > value(best) ? c : best), undefined);
}

const likeKey = (l: Liked) => `${l.name}|${l.word.toLowerCase()}`;

/**
 * What those eating that night like about a recipe, leaving out likes the week already serves, so one favorite
 * does not crowd out the rest.
 */
function freshLikes(input: PlanInput, date: string, recipe: Recipe, others: { date: string; recipeId: string }[]): Liked[] {
  const likers = (day: string) => eatingOn(day, input.week, input.settings);
  const served = new Set(others.flatMap((s) => {
    const r = input.recipes.find((x) => x.id === s.recipeId);
    return r ? likedBy(r, likers(s.date), input.settings).map(likeKey) : [];
  }));
  return likedBy(recipe, likers(date), input.settings).filter((l) => !served.has(likeKey(l)));
}
const likeBonus = (liked: Liked[]) => 2 * Math.min(2, liked.length);
const because = (reason: string, liked: Liked[]) => (liked.length ? `${reason} · ${likeNote(liked)}` : reason);

/** Cooking nights spread across the days at home, so leftovers fill the gaps. */
export function cookingNights(start: string, settings: Settings, week: Week): string[] {
  const home = weekDates(start).filter((d) =>
    !week.dinnersOut.includes(d) && !week.leftovers?.[d] && !nobodyEating(d, week, settings));
  const n = Math.min(Math.max(0, settings.nightsPerWeek), home.length);
  return Array.from({ length: n }, (_, i) => home[Math.floor((i * home.length) / n)]);
}

export function draftWeek(input: PlanInput): DraftSlot[] {
  const nights = cookingNights(input.start, input.settings, input.week);
  const byId = new Map(input.recipes.map((r) => [r.id, r]));
  const today = input.today ?? localToday();
  const carried = carryOver(input.start, input.plan, input.log, today).filter((id) => byId.has(id)).slice(0, nights.length);
  const ahead = input.plan.filter((s) => s.date >= today && s.date < input.start).map((s) => s.recipeId);
  const taken = new Set([...carried, ...ahead]);
  // Guests coming that night add their avoid words to the household's.
  const suits = (id: string, date: string) => isDinner(byId.get(id)!, settingsFor(date, input.settings, input.week));
  const proteins = carried.map((id) => proteinOf(byId.get(id)!, input.settings));
  const open = [...nights];
  const slots: DraftSlot[] = carried.flatMap((recipeId) => {
    // Without guests any night will do, even for a recipe the household's words would now rule out.
    const at = open.findIndex((date) => !input.week.guestNights?.[date] || suits(recipeId, date));
    return at < 0 ? [] : [{ date: open.splice(at, 1)[0], recipeId, reason: 'Carried over, not made yet' }];
  });
  const pool = candidates(input, taken);
  let newLeft = input.settings.newPerWeek;
  for (const date of open) {
    const c = pick(pool.filter((x) => !taken.has(x.recipe.id) && suits(x.recipe.id, date)), newLeft > 0, proteins,
      (x) => likeBonus(freshLikes(input, date, x.recipe, slots)));
    if (!c) continue;
    if (c.isNew) newLeft--;
    taken.add(c.recipe.id);
    proteins.push(c.protein);
    slots.push({ date, recipeId: c.recipe.id, reason: because(c.reason, freshLikes(input, date, c.recipe, slots)) });
  }
  return slots.sort((a, b) => a.date.localeCompare(b.date));
}

/** Another recipe for a night, of the same kind (new or made before) as the one it replaces. */
export function suggest(input: PlanInput, slots: DraftSlot[], date: string, replacing?: string): DraftSlot | undefined {
  const byId = new Map(input.recipes.map((r) => [r.id, r]));
  const old = replacing ? byId.get(replacing) : undefined;
  const wantNew = old ? recipeStatus(old, input.log, input.plan) !== 'cooked' : false;
  const taken = new Set(slots.map((s) => s.recipeId));
  const kept = slots.filter((s) => s.date !== date || s.recipeId !== replacing);
  const others = kept.map((s) => byId.get(s.recipeId)).filter((r) => !!r);
  const night = settingsFor(date, input.settings, input.week);
  const c = pick(candidates({ ...input, settings: night }, taken), wantNew, others.map((r) => proteinOf(r, input.settings)),
    (x) => likeBonus(freshLikes(input, date, x.recipe, kept)));
  return c && { date, recipeId: c.recipe.id, reason: because(c.reason, freshLikes(input, date, c.recipe, kept)) };
}

/** The week with one day's leftovers set, or cleared without \`leftover\`. */
export function withLeftover(week: Week, date: string, leftover?: { from: string; recipeId?: string }): Week {
  const { [date]: _, ...rest } = week.leftovers ?? {};
  return { ...week, leftovers: leftover ? { ...rest, [date]: leftover } : rest };
}

/** Changes one dinner in a draft: replaces `from` with `to`, adds `to` without `from`, removes without `to`. */
export function editDraft(draft: DraftSlot[], date: string, from?: string, to?: DraftSlot): DraftSlot[] {
  const at = draft.findIndex((s) => s.date === date && s.recipeId === from);
  if (at < 0) return to ? [...draft, to] : draft;
  return to ? draft.map((s, i) => (i === at ? to : s)) : draft.filter((_, i) => i !== at);
}

/** Replaces one night with a suggestion. */
export function swapSlot(input: PlanInput, draft: DraftSlot[], date: string, recipeId?: string): DraftSlot[] {
  const from = recipeId ?? draft.find((s) => s.date === date)?.recipeId;
  const next = from && suggest(input, draft, date, from);
  return next ? editDraft(draft, date, from, next) : draft;
}

const key = (s: PlanSlot) => `${s.date}|${s.meal}|${s.recipeId}`;

/** What approving a draft changes: this week's dinners are replaced and carried-over slots move forward. */
export function approve(start: string, draft: DraftSlot[], plan: PlanSlot[], log: CookLogEntry[], today = localToday()) {
  const dates = new Set(weekDates(start));
  const carried = new Set(carryOver(start, plan, log, today));
  const added: PlanSlot[] = draft.map((s) => ({ date: s.date, meal: 'dinner', recipeId: s.recipeId }));
  const keep = new Set(added.map(key));
  // A dinner already cooked this week stays on record even if the new draft leaves it out.
  const cooked = (s: PlanSlot) => log.some((e) => e.recipeId === s.recipeId && e.date >= s.date);
  const removed = plan.filter((s) => !keep.has(key(s)) &&
    ((dates.has(s.date) && s.meal === 'dinner' && !cooked(s)) || (s.date < start && s.date < today && carried.has(s.recipeId) && !cooked(s))));
  const gone = new Set(removed.map(key));
  const next = [...plan.filter((s) => !gone.has(key(s)) && !keep.has(key(s))), ...added];
  return { next, added, removed };
}
