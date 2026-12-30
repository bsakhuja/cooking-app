import { describe, expect, it } from 'vitest';
import { cookSteps } from './cook.js';
import { parseCrouton } from './crouton';
import { groupByStatus, recipeStatus, stars } from './status.js';
import { SAMPLE_LOG, SAMPLE_PLAN, SAMPLE_RECIPES } from './sample';

describe('status', () => {
  it('derives cooked / planned / not-cooked', () => {
    const g = groupByStatus(SAMPLE_RECIPES, SAMPLE_LOG, SAMPLE_PLAN);
    expect(g.cooked.map((r) => r.id)).toEqual(['s1', 's2']);
    expect(g.planned.map((r) => r.id)).toEqual(['s4']);
    expect(g['not-cooked']).toHaveLength(4);
  });
  it('cooked wins over planned; manual override counts', () => {
    const r = { ...SAMPLE_RECIPES[3], markedCooked: true };
    expect(recipeStatus(r, [], SAMPLE_PLAN)).toBe('cooked');
  });
});

describe('crouton import', () => {
  const sample = [{
    uuid: 'a', name: 'Pasta', serves: 4, duration: 10, cookingDuration: 20,
    webLink: 'https://cooking.nytimes.com/recipes/1', sourceName: 'NYT Cooking',
    ingredients: [{ order: 1, ingredient: { name: 'Spaghetti' }, quantity: { amount: 200, quantityType: 'GRAMS' } }],
    steps: [{ order: 1, step: 'Boil.' }, { order: 0, step: 'Salt water.' }],
    tags: ['dinner'],
  }];
  it('maps fields, orders steps, detects NYT', () => {
    const { recipes } = parseCrouton(sample);
    expect(recipes[0]).toMatchObject({ title: 'Pasta', sourceType: 'nyt', totalMinutes: 30, servings: 4 });
    expect(recipes[0].steps).toEqual(['Salt water.', 'Boil.']);
    expect(recipes[0].ingredients[0]).toEqual({ name: 'Spaghetti', quantity: '200 g' });
  });
  it('skips exact duplicates and nameless entries, keeps same-named recipes that differ', () => {
    const first = parseCrouton(sample).recipes;
    const variant = { ...sample[0], uuid: 'b', ingredients: [{ ingredient: { name: 'Penne' } }] };
    const res = parseCrouton([...sample, { ...sample[0], uuid: 'c' }, variant, {}], first);
    expect([res.recipes.length, res.duplicates, res.skipped]).toEqual([1, 2, 1]);
  });
  it('marks rated recipes cooked, and a second import only fills gaps', () => {
    const rated = [{ ...sample[0], rating: 4 }];
    expect(parseCrouton(rated).recipes[0]).toMatchObject({ rating: 4, markedCooked: true });
    const unrated = parseCrouton(sample).recipes;
    const again = parseCrouton(rated, unrated);
    expect(again.recipes).toEqual([]);
    expect(again.updates).toMatchObject([{ id: 'a', rating: 4, markedCooked: true }]);
    const unmarked = [{ ...again.updates[0], markedCooked: false }];
    expect(parseCrouton(rated, unmarked).updates).toEqual([]);
  });
  it('leaves an edited recipe alone on re-import, and does not bring its skipped twin back', () => {
    const file = [sample[0], { ...sample[0], uuid: 'c' }];
    const [kept] = parseCrouton(file).recipes;
    const edited = { ...kept, title: 'My pasta', ingredients: [{ name: 'Penne' }] };
    for (const again of [file, [...file].reverse()])
      expect(parseCrouton(again, [edited])).toMatchObject({ recipes: [], updates: [], duplicates: 2 });
  });
  it('handles ranges, units, sections, ratings and drops photos', () => {
    const [r] = parseCrouton({
      name: 'Salad', rating: 0, images: ['AAAA'],
      ingredients: [
        { order: 0, ingredient: { name: 'Dressing' }, quantity: { quantityType: 'SECTION' } },
        { order: 1, ingredient: { name: 'oil' }, quantity: { amount: 1, secondaryAmount: 0.5, quantityType: 'CUP' } },
        { order: 2, ingredient: { name: 'eggs' }, quantity: { amount: 2, quantityType: 'ITEM' } },
      ],
      steps: [{ order: 0, step: 'Make it', isSection: true }, { order: 1, step: 'Whisk.' }],
    }).recipes;
    expect(r.ingredients).toEqual([{ name: 'Dressing', section: true }, { name: 'oil', quantity: '½-1 cup' }, { name: 'eggs', quantity: '2' }]);
    expect(cookSteps(r.steps)).toEqual([{ text: 'Whisk.', section: 'Make it' }]);
    expect(r.rating).toBeUndefined();
    expect(JSON.stringify(r)).not.toContain('AAAA');
  });
});

describe('stars', () => {
  const r = { id: 'x', title: 'X', sourceType: 'other' as const, ingredients: [], steps: [], tags: [], rating: 2 };
  const entry = (ratings: Record<string, number>) => ({ id: 'e', recipeId: 'x', date: '2026-01-01', ratings });
  it('averages history ratings, else keeps the recipe rating', () => {
    expect(stars(r, [])).toBe(2);
    expect(stars(r, [entry({})])).toBe(2);
    expect(stars(r, [entry({ a: 5, b: 4 }), entry({ a: 4 })])).toBe(4.3);
  });
});
