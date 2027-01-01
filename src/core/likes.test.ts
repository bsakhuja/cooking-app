import { describe, expect, it } from 'vitest';
import { likedBy, likeNote } from './likes';
import { DEFAULT_SETTINGS, draftWeek, EMPTY_WEEK, type Settings } from './planner';
import type { Recipe } from './types';

const recipe = (id: string, title: string, ingredient: string): Recipe => ({
  id, title, sourceType: 'saved', tags: [], steps: [], servings: 4, ingredients: [{ quantity: '2 cups', name: ingredient }],
});
const sam = { id: 's', name: 'Sam', portion: 1, likes: ['taco'] };
const settings: Settings = { ...DEFAULT_SETTINGS, eaters: [sam], nightsPerWeek: 2 };
const input = (recipes: Recipe[], s = settings, week = EMPTY_WEEK) =>
  ({ start: '2027-01-04', recipes, log: [], plan: [], settings: s, week, today: '2027-01-01', random: () => 0 });

describe('likes', () => {
  it('matches singular and plural, whole words only', () => {
    expect(likedBy(recipe('a', 'Fish Tacos', 'cod'), [sam], settings)).toEqual([{ name: 'Sam', word: 'taco' }]);
    expect(likedBy(recipe('a', 'Noodles', 'peanuts'), [{ name: 'Ana', likes: ['peas'] }], settings)).toEqual([]);
    expect(likeNote([{ name: 'Sam', word: 'taco' }, { name: 'Ana', word: 'rice' }])).toBe('Sam and Ana like this');
  });
  const recipes = [recipe('a', 'Apple Rice', 'rice'), recipe('b', 'Bean Rice', 'rice'), recipe('t', 'Tacos', 'beef'), recipe('u', 'Taco Soup', 'beef')];
  it('nudges the draft towards them once, not all week', () => {
    const draft = draftWeek(input(recipes));
    expect(draft.filter((d) => ['t', 'u'].includes(d.recipeId))).toHaveLength(1);
    expect(draft.find((d) => d.recipeId === 't')?.reason).toContain('Sam likes taco');
  });
  it('lets avoid words win', () => {
    const draft = draftWeek(input(recipes, { ...settings, avoid: ['beef'] }));
    expect(draft.map((d) => d.recipeId).sort()).toEqual(['a', 'b']);
  });
  it('ignores someone left out that night', () => {
    const week = { ...EMPTY_WEEK, absent: Object.fromEntries(['04', '05', '06', '07', '08', '09', '10'].map((d) => [`2027-01-${d}`, ['s']])) };
    expect(draftWeek(input(recipes, { ...settings, eaters: [sam, { id: 'x', name: 'Ana', portion: 1 }] }, week)).some((d) => d.reason.includes('like'))).toBe(false);
  });
});
