/**
 * Is there enough? How much each planned dinner makes, who eats from it (at the table and on later leftover
 * nights), and the scale to cook it at. Per-dinner scales live in the week, so this needs no database change.
 */
import { fullHome, homeOn, nobodyEating, notEating } from './eaters.js';
import { extraPeople, guestLabel, guestNight } from './guests.js';
import { currentLeftover, dinnersOn } from './leftovers.js';
import { autoFactor, plannedMeals } from './grocery.js';
import { EMPTY_WEEK, weekStart, type Settings, type Week } from './planner.js';
import type { PlanSlot, Recipe } from './types.js';

const weekOf = (date: string, weeks: Record<string, Week>) => weeks[weekStart(date)] ?? EMPTY_WEEK;
export const scaleKey = (date: string, recipeId: string) => `${date}|${recipeId}`;
export const chosenScale = (date: string, recipeId: string, weeks: Record<string, Week>): number | undefined =>
  weekOf(date, weeks).scales?.[scaleKey(date, recipeId)];

/** The week with one dinner's scale set, or back to automatic without a factor. */
export function withScale(week: Week, date: string, recipeId: string, factor?: number): Week {
  const { [scaleKey(date, recipeId)]: _, ...rest } = week.scales ?? {};
  return { ...week, scales: factor ? { ...rest, [scaleKey(date, recipeId)]: factor } : rest };
}

/** The scale without a choice made for this dinner. */
export const automaticScale = (date: string, recipe: Recipe, weeks: Record<string, Week>, settings: Settings) =>
  autoFactor(recipe, settings.servings ?? 0, extraPeople(guestNight(date, weeks), settings), fullHome(settings),
    homeOn(date, weekOf(date, weeks), settings));

export const dinnerScale = (date: string, recipe: Recipe, weeks: Record<string, Week>, settings: Settings) =>
  chosenScale(date, recipe.id, weeks) ?? automaticScale(date, recipe, weeks, settings);

export const eating = (date: string, weeks: Record<string, Week>, settings: Settings) =>
  weekOf(date, weeks).dinnersOut.includes(date)
    ? 0 : homeOn(date, weekOf(date, weeks), settings) + extraPeople(guestNight(date, weeks), settings);

/** Someone from the household is left out of this night, or away. */
const short = (date: string, weeks: Record<string, Week>, settings: Settings) => notEating(date, weekOf(date, weeks), settings).length > 0;

/** What the grocery list shops for: the planned meals, less dinners on nights when nobody is eating. */
export const shoppingMeals = (start: string, plan: PlanSlot[], recipes: Recipe[], weeks: Record<string, Week>, settings: Settings) =>
  plannedMeals(start, plan, recipes).filter((m) => m.meal !== 'dinner' || !nobodyEating(m.date, weekOf(m.date, weeks), settings));

/** The later nights given to leftovers of this dinner. A night with its own dinner no longer counts. */
export function leftoverNights(date: string, recipeId: string, weeks: Record<string, Week>, plan: PlanSlot[]): string[] {
  return Object.values(weeks)
    .flatMap((w) => Object.entries(w.leftovers ?? {}))
    .filter(([day, chosen]) => {
      if (day <= date || weekOf(day, weeks).dinnersOut.includes(day) || dinnersOn(day, weeks, plan).length) return false;
      const source = currentLeftover(chosen, weeks, plan);
      return source?.from === date && source.recipeId === recipeId;
    })
    .map(([day]) => day)
    .sort();
}

export interface Portions {
  factor: number;
  eating: number; // that night
  leftovers: string[]; // later nights eating from it
  needed: number; // people fed in all
  makes?: number; // unknown without a serving count
  short: boolean;
  enough?: number; // the scale that would cover everyone, to the next quarter
  check: boolean; // something makes the amount worth showing: guests, leftovers or a chosen scale
}

export function portions(
  date: string, recipe: Recipe, weeks: Record<string, Week>, plan: PlanSlot[], settings: Settings,
): Portions {
  const factor = dinnerScale(date, recipe, weeks, settings);
  const leftovers = leftoverNights(date, recipe.id, weeks, plan);
  const tonight = eating(date, weeks, settings);
  const needed = leftovers.reduce((n, day) => n + eating(day, weeks, settings), tonight);
  const check = !!extraPeople(guestNight(date, weeks), settings) || short(date, weeks, settings) || leftovers.length > 0 ||
    !!chosenScale(date, recipe.id, weeks);
  const makes = recipe.servings ? recipe.servings * factor : undefined;
  const tooLittle = check && makes !== undefined && makes < needed - 0.01;
  return {
    factor, eating: tonight, leftovers, needed, makes, short: tooLittle, check,
    enough: tooLittle ? Math.ceil((needed / recipe.servings!) * 4) / 4 : undefined,
  };
}

export interface ScaledMeal { date: string; factor: number; makes: number; label: string }

/** If the next night this recipe is on, from today, is not cooked as written for who is eating, or by choice. */
export function nextScaledMeal(
  recipe: Recipe, today: string, weeks: Record<string, Week>, plan: PlanSlot[], settings: Settings,
): ScaledMeal | undefined {
  const drafted = Object.values(weeks).flatMap((w) => w.draft ?? []);
  const date = [...new Set([...plan, ...drafted].map((s) => s.date))].filter((d) => d >= today).sort()
    .find((d) => dinnersOn(d, weeks, plan).includes(recipe.id) && !nobodyEating(d, weekOf(d, weeks), settings));
  if (!date || !recipe.servings) return undefined;
  const night = guestNight(date, weeks);
  if (!extraPeople(night, settings) && !short(date, weeks, settings) && !chosenScale(date, recipe.id, weeks)) return undefined;
  const factor = dinnerScale(date, recipe, weeks, settings);
  const guests = guestLabel(night, settings);
  const missing = notEating(date, weekOf(date, weeks), settings).map((e) => e.name).join(', ');
  const label = [guests && `with ${guests}`, missing && `without ${missing}`].filter(Boolean).join(', ');
  return { date, factor, makes: recipe.servings * factor, label };
}
