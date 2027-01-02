import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, draftWeek, EMPTY_WEEK, isDinner } from './planner';
import { STARTER_RECIPES } from './starter-recipes';

describe('starter recipes', () => {
  it('have unique ids and can all be planned as dinners', () => {
    expect(new Set(STARTER_RECIPES.map((r) => r.id)).size).toBe(STARTER_RECIPES.length);
    expect(STARTER_RECIPES.filter((r) => !isDinner(r, DEFAULT_SETTINGS))).toEqual([]);
  });
  it('fill a new household\'s week', () => {
    const draft = draftWeek({ start: '2027-01-04', recipes: STARTER_RECIPES, log: [], plan: [], settings: DEFAULT_SETTINGS, week: EMPTY_WEEK, today: '2027-01-02' });
    expect(draft).toHaveLength(DEFAULT_SETTINGS.nightsPerWeek);
  });
});
