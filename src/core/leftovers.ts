/**
 * A night can be given to leftovers from an earlier day: a dinner cooked then, or the meal eaten out. The choice
 * is tied to the day, so if that day's dinner changes, the leftovers follow it.
 */
import { addDays, EMPTY_WEEK, weekStart, type Week } from './planner.js';
import type { PlanSlot } from './types.js';

export interface Leftover { from: string; recipeId?: string } // no recipe: the meal eaten out

/** How far back leftovers can come from. */
export const LEFTOVER_DAYS = 7;

/** The recipes on a day: the week's draft if it has one, otherwise the approved plan. */
export function dinnersOn(date: string, weeks: Record<string, Week>, plan: PlanSlot[]): string[] {
  const draft = weeks[weekStart(date)]?.draft;
  const slots = draft ?? plan.filter((s) => s.meal === 'dinner' && !s.leftoverOf);
  return slots.filter((s) => s.date === date).map((s) => s.recipeId);
}

const ateOut = (date: string, weeks: Record<string, Week>) => (weeks[weekStart(date)] ?? EMPTY_WEEK).dinnersOut.includes(date);

/** What a day could have leftovers from, newest first. */
export function leftoverSources(date: string, weeks: Record<string, Week>, plan: PlanSlot[]): Leftover[] {
  return Array.from({ length: LEFTOVER_DAYS }, (_, i) => addDays(date, -(i + 1))).flatMap((from) =>
    ateOut(from, weeks) ? [{ from }] : dinnersOn(from, weeks, plan).map((recipeId) => ({ from, recipeId })));
}

/** The leftovers as they stand now, or nothing if that day no longer has a meal. */
export function currentLeftover(l: Leftover, weeks: Record<string, Week>, plan: PlanSlot[]): Leftover | undefined {
  const dinners = dinnersOn(l.from, weeks, plan);
  const recipeId = l.recipeId && dinners.includes(l.recipeId) ? l.recipeId : dinners[0];
  return recipeId ? { from: l.from, recipeId } : ateOut(l.from, weeks) ? { from: l.from } : undefined;
}
