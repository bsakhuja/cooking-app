import { describe, expect, it } from 'vitest';
import { currentLeftover, leftoverSources } from './leftovers.js';
import { cookingNights, DEFAULT_SETTINGS, EMPTY_WEEK, withLeftover } from './planner.js';
import type { PlanSlot } from './types.js';

const plan: PlanSlot[] = [{ date: '2027-01-03', meal: 'dinner', recipeId: 'sunday' }];
const weeks = { '2027-01-04': { ...EMPTY_WEEK, dinnersOut: ['2027-01-04'] } };

describe('leftovers', () => {
  it('offers earlier dinners and meals out, across weeks, newest first', () => {
    expect(leftoverSources('2027-01-05', weeks, plan)).toEqual([{ from: '2027-01-04' }, { from: '2027-01-03', recipeId: 'sunday' }]);
  });
  it('follows the day when its dinner changes and drops a day with no meal', () => {
    expect(currentLeftover({ from: '2027-01-03', recipeId: 'old' }, weeks, plan)).toEqual({ from: '2027-01-03', recipeId: 'sunday' });
    expect(currentLeftover({ from: '2027-01-04' }, weeks, plan)).toEqual({ from: '2027-01-04' });
    expect(currentLeftover({ from: '2027-01-02' }, weeks, plan)).toBeUndefined();
  });
  it('leaves a leftovers night out of a draft, and can be cleared', () => {
    const week = withLeftover(EMPTY_WEEK, '2027-01-05', { from: '2027-01-04' });
    expect(cookingNights('2027-01-04', { ...DEFAULT_SETTINGS, nightsPerWeek: 7 }, week)).not.toContain('2027-01-05');
    expect(withLeftover(week, '2027-01-05').leftovers).toEqual({});
  });
});
