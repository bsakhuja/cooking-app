import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from './planner';
import { describeQuery, parseQuery, search, type SearchContext } from './search';
import type { Recipe } from './types';

const recipe = (id: string, title: string, ingredients: string[], more: Partial<Recipe> = {}): Recipe =>
  ({ id, title, sourceType: 'saved', steps: [], tags: [], ingredients: ingredients.map((name) => ({ name })), ...more });

const recipes = [
  recipe('tacos', 'Chicken Tacos', ['chicken thighs', 'tortillas', 'lime'], { totalMinutes: 25, rating: 5, favorite: true }),
  recipe('marsala', 'Creamy Chicken Marsala', ['chicken breast', 'mushrooms', 'heavy cream'], { totalMinutes: 50 }),
  recipe('soup', 'Mushroom Barley Soup', ['mushrooms', 'barley', 'chicken stock'], { totalMinutes: 75 }),
  recipe('curry', 'Chickpea Curry', ['chickpeas', 'coconut milk', 'spinach'], { totalMinutes: 30 }),
  recipe('rolls', 'Dinner Rolls', ['flour', 'butter', 'yeast']),
  recipe('cake', 'Crème Fraîche Cake', ['flour', 'eggs', 'walnuts'], { markedCooked: true }),
];
const ctx: SearchContext = {
  today: '2027-01-15', settings: DEFAULT_SETTINGS,
  log: [
    { id: '1', recipeId: 'soup', date: '2026-09-01', ratings: { A: 4 } },
    { id: '2', recipeId: 'curry', date: '2027-01-10', ratings: {} },
  ],
  plan: [{ date: '2027-01-16', meal: 'dinner', recipeId: 'marsala' }],
};
const found = (q: string) => search(recipes, q, ctx).map((h) => h.recipe.id).sort();

describe('plain-language search', () => {
  it('still finds by title and ingredient, part-typed', () => {
    expect(found('chick')).toEqual(['curry', 'marsala', 'soup', 'tacos']);
    expect(found('tortilla')).toEqual(['tacos']);
    expect(found('creme fraiche')).toEqual(['cake']);
    expect(found('')).toHaveLength(recipes.length);
    expect(found('the')).toEqual([]);
    expect(found('dinner rolls')).toEqual(['rolls']);
  });
  it('reads time', () => {
    expect(found('quick chicken')).toEqual(['tacos']);
    expect(found('something with chicken in under an hour')).toEqual(['marsala', 'tacos']);
    expect(found('30 minute meals')).toEqual(['curry', 'tacos']);
    expect(parseQuery('1.5 hours or less').maxMinutes).toBe(90);
    expect(parseQuery('half an hour').maxMinutes).toBe(30);
  });
  it('does not count stock as chicken', () => {
    expect(found('chicken')).toEqual(['marsala', 'tacos']);
  });
  it('leaves things out', () => {
    expect(found('chicken without mushrooms')).toEqual(['tacos']);
    expect(found('quick, no dairy')).toEqual(['curry', 'tacos']);
    expect(parseQuery('pasta, no sour cream or nuts').exclude).toEqual(['sour cream', 'nuts']);
    expect(found('no meat')).toEqual(['cake', 'curry', 'rolls']); // chicken stock counts
    expect(found('flour no nuts')).toEqual(['rolls']);
  });
  it('reads cooking history and ratings', () => {
    expect(found("chicken we haven't made")).toEqual(['marsala', 'tacos']);
    expect(found('something new with mushrooms')).toEqual(['marsala']);
    expect(found('things I have made before')).toEqual([]);
    expect(found('soup we made before')).toEqual(['soup']);
    expect(found("haven't made in a while")).toEqual(['cake', 'soup']);
    expect(found('not cooked in 3 days')).toEqual(['cake', 'curry', 'soup']);
    expect(found('favorites')).toEqual(['tacos']);
    expect(found('my favorites under an hour')).toEqual(['tacos']);
    expect(found('top rated')).toEqual(['soup', 'tacos']);
    expect(found('5 star')).toEqual(['tacos']);
    expect(found('planned')).toEqual(['marsala']);
  });
  it('takes alternatives and dinners', () => {
    expect(found('chickpea or barley')).toEqual(['curry', 'soup']);
    expect(found('quick dinner')).toEqual(['curry', 'tacos']);
  });
  it('keeps no-bake as a kind and ignores serving counts', () => {
    expect(parseQuery('strawberry no-bake dessert for two')).toMatchObject({ include: [['strawberry'], ['dessert'], ['no bake']], exclude: [] });
    expect(parseQuery('simmer for 2 hours').maxMinutes).toBe(120);
  });
  it('says how it read the query', () => {
    expect(describeQuery("quick chicken we haven't made, no mushrooms")).toEqual(['30 min or less (only recipes with a time)', 'not made yet', 'no mushrooms']);
    expect(describeQuery('chicken tacos')).toEqual([]);
  });
});
