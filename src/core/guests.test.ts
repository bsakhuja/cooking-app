import { describe, expect, it } from 'vitest';
import { fromWeek, toWeek } from '../data/rows';
import { conflicts, nextGuestMeal, settingsFor, withGuests } from './guests';
import { buildList } from './grocery';
import { DEFAULT_SETTINGS, draftWeek, EMPTY_WEEK, type Settings } from './planner';
import type { Recipe } from './types';

const recipe = (id: string, title: string, ingredient: string): Recipe => ({
  id, title, sourceType: 'saved', tags: [], steps: [], servings: 4, ingredients: [{ quantity: '2 cups', name: ingredient }],
});
const sam = { id: 'g1', name: 'Sam', avoid: ['peanut'] };
const settings: Settings = { ...DEFAULT_SETTINGS, guests: [sam], nightsPerWeek: 1 };
const satay = recipe('a', 'Satay', 'peanuts');
const rice = recipe('b', 'Rice Bowl', 'rice');
const friday = '2027-01-08';
const week = withGuests(EMPTY_WEEK, '2027-01-04', { ids: ['g1'], others: 0 });

describe('guests', () => {
  it('adds their avoid words for that night only', () => {
    expect(settingsFor('2027-01-04', settings, week).avoid).toEqual(['peanut']);
    expect(settingsFor('2027-01-05', settings, week).avoid).toEqual([]);
  });
  it('names who avoids what', () => expect(conflicts(satay, [sam])).toEqual(['Sam avoids peanut']));
  it('keeps the draft clear of them', () => {
    const draft = draftWeek({ start: '2027-01-04', recipes: [satay, rice], log: [], plan: [], settings, week, today: '2027-01-01', random: () => 0 });
    expect(draft.map((s) => s.recipeId)).toEqual(['b']);
  });
  it('moves a carried-over dinner to a night it suits', () => {
    const draft = draftWeek({
      start: '2027-01-04', recipes: [satay, rice], log: [], settings: { ...settings, nightsPerWeek: 2 }, week,
      plan: [{ date: '2026-12-30', meal: 'dinner', recipeId: 'a' }], today: '2027-01-01',
    });
    expect(draft.find((s) => s.recipeId === 'a')!.date).not.toBe('2027-01-04');
  });
  it('scales the next guest night and the grocery list', () => {
    const weeks = { '2027-01-04': withGuests(EMPTY_WEEK, friday, { ids: ['g1'], others: 3 }) };
    const meal = nextGuestMeal(rice, '2027-01-04', weeks, [{ date: friday, meal: 'dinner', recipeId: 'b' }], settings);
    expect(meal).toMatchObject({ people: 8, factor: 2, label: 'Sam, 3 more' });
    expect(buildList([rice], 0, [], [4])[0].amount).toBe('4 cups');
    expect(buildList([rice], 2, [], [2])[0].amount).toBe('2 cups');
  });
  it('clears a night and survives saving', () => {
    expect(withGuests(week, '2027-01-04').guestNights).toEqual({});
    expect(toWeek(fromWeek('2027-01-04', week, false, 'h')).guestNights).toEqual(week.guestNights);
  });
});
