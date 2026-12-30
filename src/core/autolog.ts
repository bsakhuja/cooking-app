/**
 * Planned dinners count as cooked once their day has passed. `autoLoggedThrough` is the last day already
 * handled, so removing an entry ("we didn't make that") sticks, and nothing before the feature was on is filled in.
 */
import { addDays, type Settings } from './planner.js';
import type { CookLogEntry, PlanSlot } from './types.js';

export const AUTO_NOTE = 'Added from the meal plan';

/** The dinners to log now: after the last handled day, before today, not eaten out and not already logged. */
export function dueCooks(plan: PlanSlot[], log: CookLogEntry[], settings: Settings, dinnersOut: string[], today: string) {
  const from = settings.autoLoggedThrough;
  if (settings.autoLog === false || !from) return [];
  const due = new Map<string, { recipeId: string; date: string }>();
  for (const s of plan) {
    if (s.date <= from || s.date >= today || s.leftoverOf || dinnersOut.includes(s.date)) continue;
    if (log.some((e) => e.recipeId === s.recipeId && e.date >= s.date)) continue;
    due.set(`${s.recipeId}|${s.date}`, { recipeId: s.recipeId, date: s.date });
  }
  return [...due.values()];
}

/** The watermark to save after a run: yesterday, and never backwards. */
export function handledThrough(settings: Settings, today: string): string {
  const yesterday = addDays(today, -1);
  const from = settings.autoLoggedThrough;
  return from && from > yesterday ? from : yesterday;
}
