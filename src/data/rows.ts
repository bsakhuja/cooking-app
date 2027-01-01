/** Mapping between database rows (snake_case, nulls) and app types. */
import type { Week } from '../core/planner.js';
import type { CookLogEntry, PlanSlot, Recipe } from '../core/types.js';

export const fromRecipe = (r: Recipe, household_id: string) => ({
  household_id,
  id: r.id,
  title: r.title,
  source_url: r.sourceUrl ?? null,
  source_name: r.sourceName ?? null,
  source_type: r.sourceType,
  ingredients: r.ingredients,
  steps: r.steps,
  tags: r.tags,
  servings: r.servings ?? null,
  total_minutes: r.totalMinutes ?? null,
  notes: r.notes ?? null,
  rating: r.rating ?? null,
  marked_cooked: r.markedCooked ?? false,
  photo_count: r.photoCount ?? 0,
});

/** The columns an edit may change. Ratings, cooked mark and photo count are saved on their own. */
export const fromEdit = (r: Recipe) => {
  const { household_id: _h, id: _id, rating: _r, marked_cooked: _m, photo_count: _p, ...columns } = fromRecipe(r, '');
  return columns;
};

export const toRecipe = (x: any): Recipe => ({
  id: x.id,
  title: x.title,
  sourceUrl: x.source_url ?? undefined,
  sourceName: x.source_name ?? undefined,
  sourceType: x.source_type,
  ingredients: x.ingredients,
  steps: x.steps,
  tags: x.tags,
  servings: x.servings ?? undefined,
  totalMinutes: x.total_minutes ?? undefined,
  notes: x.notes ?? undefined,
  rating: x.rating ?? undefined,
  markedCooked: x.marked_cooked,
  photoCount: x.photo_count || undefined,
  favorite: x.favorite || undefined,
  createdAt: x.created_at ?? undefined,
});

export const fromLog = (e: CookLogEntry, household_id: string) => ({
  household_id,
  id: e.id,
  recipe_id: e.recipeId,
  date: e.date,
  ratings: e.ratings,
  notes: e.notes ?? null,
  would_repeat: e.wouldRepeat ?? null,
});

export const toLog = (x: any): CookLogEntry => ({
  id: x.id,
  recipeId: x.recipe_id,
  date: x.date,
  ratings: x.ratings,
  notes: x.notes ?? undefined,
  wouldRepeat: x.would_repeat ?? undefined,
});

export const toSlot = (x: any): PlanSlot => ({
  date: x.date,
  meal: x.meal,
  recipeId: x.recipe_id,
  leftoverOf: x.leftover_of ?? undefined,
});

// Drafts live in plan_weeks.overrides so they never appear as planned dinners before approval.
export const fromWeek = (start_date: string, w: Week, approved: boolean, household_id: string) => ({
  household_id,
  start_date,
  guests: w.guests ? [w.guests] : [],
  overrides: { dinnersOut: w.dinnersOut, draft: w.draft, leftovers: w.leftovers, guestNights: w.guestNights, scales: w.scales, absent: w.absent },
  approved,
});

export const toWeek = (x: any): Week => ({
  guests: x.guests.join(', '),
  dinnersOut: x.overrides.dinnersOut ?? [],
  draft: x.overrides.draft ?? null,
  ...(x.overrides.leftovers && { leftovers: x.overrides.leftovers }),
  ...(x.overrides.guestNights && { guestNights: x.overrides.guestNights }),
  ...(x.overrides.scales && { scales: x.overrides.scales }),
  ...(x.overrides.absent && { absent: x.overrides.absent }),
});
