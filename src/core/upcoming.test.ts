import { describe, expect, it } from 'vitest';
import { nightLabel, upcomingDinners, UPCOMING } from './upcoming';
import type { PlanSlot, Recipe } from './types';

const recipe = (id: string): Recipe => ({ id, title: id, sourceType: 'other', ingredients: [], steps: [], tags: [] });
const slot = (date: string, recipeId: string, meal: PlanSlot['meal'] = 'dinner'): PlanSlot => ({ date, meal, recipeId });

describe('upcoming dinners', () => {
  const recipes = 'abcdefghij'.split('').map(recipe);

  it('starts today, runs across weeks, and skips the past, lunches and missing recipes', () => {
    const plan = [slot('2027-01-05', 'c'), slot('2026-12-30', 'a'), slot('2026-12-31', 'b'), slot('2027-01-01', 'd', 'lunch'), slot('2027-01-02', 'gone')];
    expect(upcomingDinners(plan, recipes, '2026-12-31').map((u) => u.recipe.id)).toEqual(['b', 'c']);
  });

  it('stops after a week of dinners', () => {
    const plan = recipes.map((r, n) => slot(`2027-01-${String(n + 1).padStart(2, '0')}`, r.id));
    expect(upcomingDinners(plan, recipes, '2027-01-01')).toHaveLength(UPCOMING);
  });

  it('names the night', () => {
    expect(nightLabel('2026-12-31', '2026-12-31')).toBe('Tonight');
    expect(nightLabel('2027-01-01', '2026-12-31')).toBe('Tomorrow');
    expect(nightLabel('2027-01-04', '2026-12-31')).toBe('Monday');
    expect(nightLabel('2027-01-07', '2026-12-31')).toBe('Thursday, Jan 7');
  });
});
