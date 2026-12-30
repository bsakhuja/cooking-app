import { describe, expect, it } from 'vitest';
import { editDraft, approve, carryOver, cookingNights, DEFAULT_SETTINGS, draftWeek, EMPTY_WEEK, isDinner, swapSlot, weekStart, type PlanInput } from './planner.js';
import type { Recipe } from './types.js';

const r = (id: string, title = `Dinner ${id}`, extra: Partial<Recipe> = {}): Recipe =>
  ({ id, title, sourceType: 'saved', ingredients: [{ name: 'onion' }], steps: [], tags: [], ...extra });
const recipes = [...'abcdefgh'].map((id, i) => r(id, undefined, { markedCooked: i < 5 }));
const input = (over: Partial<PlanInput> = {}): PlanInput =>
  ({ start: '2027-01-04', recipes, log: [], plan: [], settings: DEFAULT_SETTINGS, week: EMPTY_WEEK, random: () => 0.5, ...over });

describe('planner', () => {
  it('finds Monday', () => {
    expect([weekStart('2027-01-04'), weekStart('2027-01-10')]).toEqual(['2027-01-04', '2027-01-04']);
  });
  it('spreads cooking nights around dinners out', () => {
    expect(cookingNights('2027-01-04', DEFAULT_SETTINGS, { ...EMPTY_WEEK, dinnersOut: ['2027-01-04'] }))
      .toEqual(['2027-01-05', '2027-01-06', '2027-01-08', '2027-01-09']);
  });
  it('filters out other courses and avoided words', () => {
    const s = { ...DEFAULT_SETTINGS, avoid: ['chili', 'fried'] };
    expect(isDinner(r('1', 'Banana Bread'), s)).toBe(false);
    expect(isDinner(r('2', 'Shrimp in Garlic Sauce'), s)).toBe(true);
    expect(isDinner(r('3', 'Chicken Pot Pie'), s)).toBe(true);
    expect(isDinner(r('4', 'Fried Rice'), s)).toBe(false);
    expect(isDinner(r('5', 'Stew', { ingredients: [{ name: 'chili flakes' }] }), s)).toBe(false);
    expect(isDinner(r('6', 'Lemon Loaf', { tags: ['Dessert'] }), s)).toBe(false);
  });
  it('drafts the requested nights with one new recipe', () => {
    const draft = draftWeek(input());
    expect(draft).toHaveLength(4);
    expect(draft.filter((s) => s.reason.startsWith('New'))).toHaveLength(1);
    expect(new Set(draft.map((s) => s.recipeId)).size).toBe(4);
  });
  it('carries over unmade dinners first and skips recently cooked ones', () => {
    const plan = [{ date: '2026-12-29', meal: 'dinner' as const, recipeId: 'h' }, { date: '2026-12-30', meal: 'dinner' as const, recipeId: 'a' }];
    const log = [{ id: '1', recipeId: 'a', date: '2026-12-30', ratings: {} }];
    expect(carryOver('2027-01-04', plan, log, '2027-01-02')).toEqual(['h']);
    const draft = draftWeek(input({ plan, log, today: '2027-01-02' }));
    expect(draft[0]).toMatchObject({ recipeId: 'h', reason: 'Carried over, not made yet' });
    expect(draft.map((s) => s.recipeId)).not.toContain('a');
    const result = approve('2027-01-04', draft, plan, log, '2027-01-02');
    expect(result.removed).toEqual([plan[0]]);
    expect(result.next).toContainEqual(plan[1]);
    expect(result.next).toHaveLength(5);
  });
  it('leaves dinners still ahead alone when next week is drafted early', () => {
    const plan = [{ date: '2027-01-03', meal: 'dinner' as const, recipeId: 'h' }];
    expect(carryOver('2027-01-04', plan, [], '2027-01-02')).toEqual([]);
    const draft = draftWeek(input({ plan, today: '2027-01-02', settings: { ...DEFAULT_SETTINGS, nightsPerWeek: 7 } }));
    expect(draft.map((s) => s.recipeId)).not.toContain('h');
    expect(approve('2027-01-04', draft, plan, [], '2027-01-02').removed).toEqual([]);
  });
  it('swaps one night only', () => {
    const draft = draftWeek(input());
    const next = swapSlot(input(), draft, draft[1].date);
    expect(next[1].recipeId).not.toBe(draft[1].recipeId);
    expect(next.filter((s, i) => s.recipeId === draft[i].recipeId)).toHaveLength(3);
  });
});

describe('editing a draft by hand', () => {
  const slot = (date: string, recipeId: string) => ({ date, recipeId, reason: '' });
  const draft = [slot('2026-12-28', 'a'), slot('2026-12-29', 'b')];

  it('replaces, adds and removes one dinner', () => {
    expect(editDraft(draft, '2026-12-28', 'a', slot('2026-12-28', 'c')).map((s) => s.recipeId)).toEqual(['c', 'b']);
    expect(editDraft(draft, '2026-12-28', undefined, slot('2026-12-28', 'c')).map((s) => s.recipeId)).toEqual(['a', 'b', 'c']);
    expect(editDraft(draft, '2026-12-29', 'b').map((s) => s.recipeId)).toEqual(['a']);
  });
});
