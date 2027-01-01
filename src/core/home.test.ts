import { describe, expect, it } from 'vitest';
import { nextFreeNight, planReminder, recipeOfDay, somethingNew, toRate } from './home';
import { DEFAULT_SETTINGS, EMPTY_WEEK } from './planner';
import type { CookLogEntry, PlanSlot, Recipe } from './types';

const recipe = (id: string): Recipe => ({ id, title: `Dish ${id}`, sourceType: 'other', ingredients: [{ name: 'rice' }], steps: [], tags: [] });
const slot = (date: string, recipeId = 'a'): PlanSlot => ({ date, meal: 'dinner', recipeId });
const cook = (id: string, date: string, recipeId: string, ratings = {}): CookLogEntry => ({ id, date, recipeId, ratings });
const draft = { ...EMPTY_WEEK, draft: [{ date: '2027-01-04', recipeId: 'a', reason: '' }] };
// 2026-12-31 is a Thursday; its week starts Monday 2026-12-28.

describe('plan reminder', () => {
  it('asks about this week when nothing is left in it', () => {
    expect(planReminder('2026-12-31', { weeks: {}, plan: [slot('2026-12-29')] })).toEqual({ kind: 'plan', start: '2026-12-28', next: false });
  });
  it('counts a night out or leftovers as planned', () => {
    const weeks = { '2026-12-28': { ...EMPTY_WEEK, dinnersOut: ['2027-01-02'] } };
    expect(planReminder('2026-12-31', { weeks, plan: [] })).toBeNull();
  });
  it('points at a draft waiting for next week', () => {
    const data = { weeks: { '2027-01-04': draft }, plan: [slot('2027-01-01')] };
    expect(planReminder('2026-12-31', data)).toEqual({ kind: 'draft', start: '2027-01-04', next: true });
  });
  it('asks about next week only from Saturday', () => {
    const data = { weeks: {}, plan: [slot('2027-01-03')] };
    expect(planReminder('2027-01-01', data)).toBeNull();
    expect(planReminder('2027-01-02', data)).toEqual({ kind: 'plan', start: '2027-01-04', next: true });
    expect(planReminder('2027-01-02', { weeks: {}, plan: [slot('2027-01-03'), slot('2027-01-05')] })).toBeNull();
  });
});

describe('picks', () => {
  const recipes = 'abcdefgh'.split('').map(recipe);
  const base = { recipes, log: [], plan: [], settings: DEFAULT_SETTINGS };

  it('gives one recipe a day, changing between days', () => {
    expect(recipeOfDay('2026-12-31', base)).toBe(recipeOfDay('2026-12-31', { ...base, recipes: [...recipes].reverse() }));
    const month = Array.from({ length: 28 }, (_, i) => recipeOfDay(`2027-02-${String(i + 1).padStart(2, '0')}`, base)!.id);
    expect(new Set(month).size).toBeGreaterThan(4);
  });
  it('skips recent cooks and keeps the pick after today\u2019s is cooked', () => {
    const log = recipes.slice(1).map((r, i) => cook(String(i), '2026-12-20', r.id));
    expect(recipeOfDay('2026-12-31', { ...base, log })?.id).toBe('a');
    expect(recipeOfDay('2026-12-31', { ...base, log: [...log, cook('z', '2026-12-31', 'a')] })?.id).toBe('a');
  });
  it('offers only untried dinners, then the next few', () => {
    const data = { ...base, log: [cook('1', '2025-01-01', 'a')], plan: [slot('2027-01-01', 'b')] };
    const first = somethingNew('2026-12-31', 0, 3, data);
    const second = somethingNew('2026-12-31', 1, 3, data);
    const ids = [...first, ...second].map((r) => r.id);
    expect(new Set(ids).size).toBe(6);
    expect(ids).not.toContain('a');
    expect(ids).not.toContain('b');
  });
});

describe('to rate', () => {
  const recipes = 'abc'.split('').map(recipe);
  it('lists the latest unrated cook of each recipe from the last two weeks', () => {
    const log = [
      cook('1', '2026-12-30', 'a'), cook('2', '2026-12-28', 'a'),
      cook('3', '2026-12-29', 'b', { A: 4 }), cook('4', '2026-12-20', 'b'),
      cook('5', '2026-12-01', 'c'),
    ];
    expect(toRate('2026-12-31', log, recipes).map((x) => x.entry.id)).toEqual(['1']);
    expect(toRate('2026-12-31', log, recipes, ['1'])).toEqual([]);
  });
});

describe('next free night', () => {
  it('passes over dinners, nights out and drafted nights', () => {
    const weeks = { '2026-12-28': { ...EMPTY_WEEK, dinnersOut: ['2027-01-01'] }, '2027-01-04': draft };
    const plan = [slot('2026-12-31'), slot('2027-01-02'), slot('2027-01-03')];
    expect(nextFreeNight('2026-12-31', { weeks, plan })).toBe('2027-01-05');
  });
});
