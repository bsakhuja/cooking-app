/** Orders for the Recipes tab. The iOS app has the same ones in SimmerCore/Sort.swift. */
import { stars } from './status.js';
import type { CookLogEntry, Recipe } from './types.js';

export const SORTS = {
  name: 'Name (A–Z)',
  added: 'Newest added',
  rating: 'Top rated',
  time: 'Quickest',
  cooked: 'Recently cooked',
  stale: 'Cooked longest ago',
} as const;
export type Sort = keyof typeof SORTS;

const byTitle = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;

/** Recipes with nothing to sort on (no rating, time or date) go last, and ties go by name. */
export function sortRecipes(recipes: Recipe[], sort: Sort, log: CookLogEntry[]): Recipe[] {
  const last = new Map<string, string>();
  for (const e of log) if (e.date > (last.get(e.recipeId) ?? '')) last.set(e.recipeId, e.date);
  const value = (r: Recipe): string | number | undefined =>
    sort === 'added' ? r.createdAt
      : sort === 'rating' ? stars(r, log)
        : sort === 'time' ? r.totalMinutes || undefined
          : sort === 'name' ? undefined : last.get(r.id);
  const up = sort === 'time' || sort === 'stale' ? 1 : -1;
  // Worked out once per recipe: stars() reads the whole log.
  return recipes
    .map((r) => ({ r, v: value(r) }))
    .sort((a, b) => {
      if (a.v === b.v) return byTitle(a.r.title, b.r.title);
      if (a.v === undefined) return 1;
      if (b.v === undefined) return -1;
      return a.v < b.v ? -up : up;
    })
    .map((x) => x.r);
}
