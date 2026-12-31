/**
 * Guests: saved people with foods they avoid, and who is coming on which night. Profiles live in the household
 * settings and nights in the week, so neither needs a database change.
 */
import { EMPTY_WEEK, hasWord, recipeText, weekStart, type Settings, type Week } from './planner.js';
import { dinnersOn } from './leftovers.js';
import type { PlanSlot, Recipe } from './types.js';

export interface Guest { id: string; name: string; avoid: string[] }
export interface GuestNight { ids: string[]; others: number } // saved guests, plus people without a profile

export const guestNight = (date: string, weeks: Record<string, Week>): GuestNight | undefined =>
  (weeks[weekStart(date)] ?? EMPTY_WEEK).guestNights?.[date];

/** Saved guests coming that night. A profile that was since removed no longer counts. */
export const guestsAt = (night: GuestNight | undefined, settings: Settings): Guest[] =>
  (settings.guests ?? []).filter((g) => night?.ids.includes(g.id));

export const extraPeople = (night: GuestNight | undefined, settings: Settings) =>
  guestsAt(night, settings).length + (night?.others ?? 0);

export function guestLabel(night: GuestNight | undefined, settings: Settings): string {
  const names = guestsAt(night, settings).map((g) => g.name);
  const others = night?.others ?? 0;
  if (others) names.push(names.length ? `${others} more` : `${others} ${others === 1 ? 'guest' : 'guests'}`);
  return names.join(', ');
}

/** The settings for one night: the household's avoid words plus those of everyone coming. */
export function settingsFor(date: string, settings: Settings, week: Week): Settings {
  const theirs = guestsAt(week.guestNights?.[date], settings).flatMap((g) => g.avoid);
  return theirs.length ? { ...settings, avoid: [...settings.avoid, ...theirs] } : settings;
}

/** Which of these guests avoid something in the recipe. A text match, like the household's avoid words. */
export function conflicts(recipe: Recipe, guests: Guest[]): string[] {
  const all = recipeText(recipe);
  return guests.flatMap((g) => {
    const found = g.avoid.filter((w) => w.trim() && hasWord(all, w));
    return found.length ? [`${g.name} avoids ${found.join(', ')}`] : [];
  });
}

/** The week with one night's guests set, or cleared when nobody is coming. */
export function withGuests(week: Week, date: string, night?: GuestNight): Week {
  const { [date]: _, ...rest } = week.guestNights ?? {};
  return { ...week, guestNights: night && (night.ids.length || night.others) ? { ...rest, [date]: night } : rest };
}

/**
 * How many to cook for when guests come. The household's own number is its servings setting; without one, the
 * recipe as written is taken to feed the household.
 */
export const peopleFor = (recipe: Recipe, settings: Settings, extra: number) =>
  (settings.servings ?? recipe.servings ?? 0) + extra;

export interface GuestMeal { date: string; extra: number; people: number; factor: number; label: string }

/** If the next night this recipe is on, from today, has guests: how much to make. Needs a serving count. */
export function nextGuestMeal(
  recipe: Recipe, today: string, weeks: Record<string, Week>, plan: PlanSlot[], settings: Settings,
): GuestMeal | undefined {
  const drafted = Object.values(weeks).flatMap((w) => w.draft ?? []);
  const date = [...new Set([...plan, ...drafted].map((s) => s.date))].filter((d) => d >= today).sort()
    .find((d) => dinnersOn(d, weeks, plan).includes(recipe.id));
  if (!date) return undefined;
  const night = guestNight(date, weeks);
  const extra = extraPeople(night, settings);
  if (!extra || !recipe.servings) return undefined;
  const people = peopleFor(recipe, settings, extra);
  return { date, extra, people, factor: people / recipe.servings, label: guestLabel(night, settings) };
}
