import { addDays } from './planner.js';
import type { PlanSlot, Recipe } from './types.js';

/** How many dinners the top of the library shows. */
export const UPCOMING = 7;

export interface Upcoming { date: string; recipe: Recipe }

/** Approved dinners from today on, soonest first, running into later weeks. */
export function upcomingDinners(plan: PlanSlot[], recipes: Recipe[], today: string): Upcoming[] {
  const byId = new Map(recipes.map((r) => [r.id, r]));
  return plan
    .filter((s) => s.meal === 'dinner' && s.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date)) // stable: two on one night keep their order
    .flatMap((s) => {
      const recipe = byId.get(s.recipeId);
      return recipe ? [{ date: s.date, recipe }] : [];
    })
    .slice(0, UPCOMING);
}

/** "Tonight", "Tomorrow", a weekday within the next six days, and the date after that. */
export function nightLabel(date: string, today: string): string {
  if (date === today) return 'Tonight';
  if (date === addDays(today, 1)) return 'Tomorrow';
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    ...(date > addDays(today, 6) && { month: 'short', day: 'numeric' }),
  });
}
