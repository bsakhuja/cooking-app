import { describe, expect, it } from 'vitest';
import { fromWeek, toWeek } from '../data/rows';
import { withGuests } from './guests';
import { buildList } from './grocery';
import { DEFAULT_SETTINGS, EMPTY_WEEK, withLeftover, type Settings } from './planner';
import { dinnerScale, nextScaledMeal, portions, withScale } from './servings';
import type { PlanSlot, Recipe } from './types';

const rice: Recipe = { id: 'b', title: 'Rice', sourceType: 'saved', tags: [], steps: [], servings: 4, ingredients: [{ quantity: '2 cups', name: 'rice' }] };
const settings: Settings = { ...DEFAULT_SETTINGS, guests: [{ id: 'g1', name: 'Sam', avoid: [] }] };
const monday = '2027-01-04';
const friday = '2027-01-08';
const plan: PlanSlot[] = [{ date: friday, meal: 'dinner', recipeId: 'b' }];
const guests = (others: number) => ({ [monday]: withGuests(EMPTY_WEEK, friday, { ids: ['g1'], others }) });

describe('servings', () => {
  it('leaves a recipe as written while it serves everyone', () => expect(dinnerScale(friday, rice, guests(0), settings)).toBe(1));
  it('scales up when guests outnumber it', () => {
    expect(dinnerScale(friday, rice, guests(5), settings)).toBe(2);
    expect(dinnerScale(friday, rice, guests(5), { ...settings, servings: 4 })).toBe(2.5);
    expect(nextScaledMeal(rice, monday, guests(5), plan, settings)).toMatchObject({ makes: 8, label: 'with Sam, 5 more' });
  });
  it('warns when leftovers need more than it makes, until scaled', () => {
    const week = withLeftover(withLeftover(EMPTY_WEEK, '2027-01-09', { from: friday, recipeId: 'b' }), '2027-01-10', { from: friday, recipeId: 'b' });
    const weeks = { [monday]: week };
    expect(portions(friday, rice, weeks, plan, settings)).toMatchObject({ makes: 4, needed: 6, short: true, enough: 1.5 });
    const scaled = { [monday]: withScale(week, friday, 'b', 1.5) };
    expect(portions(friday, rice, scaled, plan, settings)).toMatchObject({ makes: 6, short: false });
  });
  it('says nothing about an ordinary dinner', () =>
    expect(portions(friday, { ...rice, servings: 1 }, {}, plan, settings)).toMatchObject({ check: false, short: false }));
  it('shops at the chosen scale and keeps it when saved', () => {
    expect(buildList([rice], 0, [], [2])[0].amount).toBe('4 cups');
    const week = withScale(EMPTY_WEEK, friday, 'b', 2);
    expect(toWeek(fromWeek(monday, week, false, 'h')).scales).toEqual(week.scales);
    expect(withScale(week, friday, 'b').scales).toEqual({});
  });
});
