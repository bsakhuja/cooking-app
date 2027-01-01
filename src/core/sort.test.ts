import { describe, expect, it } from 'vitest';
import { sortRecipes, type Sort } from './sort';
import type { CookLogEntry, Recipe } from './types';

const recipe = (id: string, extra: Partial<Recipe> = {}): Recipe =>
  ({ id, title: id, sourceType: 'other', ingredients: [], steps: [], tags: [], ...extra });

const recipes = [
  recipe('Dal', { rating: 3, totalMinutes: 60, createdAt: '2026-12-29T10:00:00+00:00' }),
  recipe('apple crisp', { createdAt: '2026-12-31T10:00:00+00:00' }),
  recipe('Curry', { rating: 5, totalMinutes: 25 }),
  recipe('Bread', { totalMinutes: 0, createdAt: '2026-12-29T10:00:00+00:00' }),
];
const cook = (recipeId: string, date: string, ratings = {}): CookLogEntry => ({ id: recipeId + date, recipeId, date, ratings });
const log = [cook('Dal', '2026-12-01', { a: 4 }), cook('Bread', '2026-11-01'), cook('Bread', '2026-12-20')];
const order = (sort: Sort) => sortRecipes(recipes, sort, log).map((r) => r.id);

describe('sortRecipes', () => {
  it('sorts by name, ignoring case', () => expect(order('name')).toEqual(['apple crisp', 'Bread', 'Curry', 'Dal']));
  it('puts the newest first, then unknown dates', () => expect(order('added')).toEqual(['apple crisp', 'Bread', 'Dal', 'Curry']));
  it('rates from the history before the recipe', () => expect(order('rating')).toEqual(['Curry', 'Dal', 'apple crisp', 'Bread']));
  it('puts recipes without a time last', () => expect(order('time')).toEqual(['Curry', 'Dal', 'apple crisp', 'Bread']));
  it('orders by the latest cook, both ways', () => {
    expect(order('cooked')).toEqual(['Bread', 'Dal', 'apple crisp', 'Curry']);
    expect(order('stale')).toEqual(['Dal', 'Bread', 'apple crisp', 'Curry']);
  });
});
