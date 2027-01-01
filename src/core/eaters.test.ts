import { describe, expect, it } from 'vitest';
import { fromWeek, toWeek } from '../data/rows';
import { addAway, homeOn, nobodyEating, pickDay, withAbsent, withEaters, type Eater } from './eaters';
import { autoFactor } from './grocery';
import { withGuests } from './guests';
import { planReminder } from './home';
import { cookingNights, DEFAULT_SETTINGS, EMPTY_WEEK, weekDates, type Settings } from './planner';
import { eating, nextScaledMeal, portions, shoppingMeals } from './servings';
import type { PlanSlot, Recipe } from './types';

const ana: Eater = { id: 'a', name: 'Ana', portion: 1 };
const ben: Eater = { id: 'b', name: 'Ben', portion: 1, away: [{ from: '2027-01-05', to: '2027-01-07' }] };
const kid: Eater = { id: 'k', name: 'Kit', portion: 0.5 };
const settings: Settings = withEaters({ ...DEFAULT_SETTINGS, nightsPerWeek: 7 }, [ana, ben, kid]);
const recipe: Recipe = { id: 'r', title: 'Soup', sourceType: 'saved', tags: [], steps: [], servings: 4, ingredients: [{ name: 'stock', quantity: '4 cups' }] };
const mon = '2027-01-04', tue = '2027-01-05';
const plan: PlanSlot[] = [{ date: mon, meal: 'dinner', recipeId: 'r' }];
const allOut = ['a', 'b', 'k'].reduce((w, id) => withAbsent(w, mon, id, true), EMPTY_WEEK);

describe('who is eating', () => {
  it('counts everyone by portion unless left out or away', () => {
    expect(settings.people).toBe(3);
    expect(homeOn(mon, EMPTY_WEEK, settings)).toBe(2.5);
    expect(homeOn(tue, EMPTY_WEEK, settings)).toBe(1.5);
    expect(homeOn(mon, withAbsent(EMPTY_WEEK, mon, 'k', true), settings)).toBe(2);
    expect(withAbsent(withAbsent(EMPTY_WEEK, mon, 'k', true), mon, 'k', false).absent).toEqual({});
  });
  it('shrinks a dinner when people are missing, to the next quarter', () => {
    expect(autoFactor(recipe, 0, 0, 2.5, 2.5)).toBe(1);
    expect(autoFactor(recipe, 0, 0, 2.5, 1.5)).toBe(0.75);
    expect(autoFactor(recipe, 5, 0, 2.5, 1.5)).toBe(0.75);
    expect(autoFactor(recipe, 0, 4, 2.5, 1.5)).toBe(1.5); // guests fill the empty places
  });
  it('leaves a night with nobody out of the draft and the grocery list', () => {
    expect(nobodyEating(mon, allOut, settings)).toBe(true);
    expect(cookingNights(mon, settings, allOut)).not.toContain(mon);
    expect(shoppingMeals(mon, plan, [recipe], { [mon]: allOut }, settings)).toEqual([]);
    expect(eating(mon, { [mon]: allOut }, settings)).toBe(0);
  });
  it('still cooks for guests when the household is out', () => {
    const week = withGuests(allOut, mon, { ids: [], others: 2 });
    expect(nobodyEating(mon, week, settings)).toBe(false);
    expect(eating(mon, { [mon]: week }, settings)).toBe(2);
  });
  it('says who is missing', () => {
    const weeks = { [mon]: withAbsent(EMPTY_WEEK, mon, 'a', true) };
    expect(portions(mon, recipe, weeks, plan, settings)).toMatchObject({ eating: 1.5, check: true, short: false });
    expect(nextScaledMeal(recipe, mon, weeks, plan, settings)).toMatchObject({ factor: 0.75, label: 'without Ana' });
  });
  it('asks for no plan for a week away', () => {
    const gone = withEaters(settings, [{ ...ana, away: [{ from: mon, to: '2027-01-17' }] }]);
    expect(weekDates(mon).every((d) => nobodyEating(d, EMPTY_WEEK, gone))).toBe(true);
    expect(planReminder(mon, { weeks: {}, plan: [], settings: gone })).toBeNull();
  });
  it('survives a save and load', () => expect(toWeek(fromWeek(mon, allOut, false, 'h')).absent).toEqual(allOut.absent));
});

describe('away calendar', () => {
  it('takes a first and then a last day', () => {
    const one = pickDay(undefined, mon);
    expect(pickDay(one, tue)).toEqual({ from: mon, to: tue });
    expect(pickDay(pickDay(one, tue), '2027-01-09')).toEqual({ from: '2027-01-09', to: '2027-01-09' });
    expect(pickDay(pickDay(undefined, tue), mon)).toEqual({ from: mon, to: mon });
  });
  it('joins trips that touch and drops old ones', () => {
    const [a] = addAway([{ ...ben, away: [{ from: '2026-11-01', to: '2026-11-02' }, { from: '2027-01-05', to: '2027-01-07' }] }], ['b'], { from: '2027-01-08', to: '2027-01-09' }, '2026-12-20');
    expect(a.away).toEqual([{ from: '2027-01-05', to: '2027-01-09' }]);
  });
});
