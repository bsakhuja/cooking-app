import { describe, expect, it } from 'vitest';
import { parseCrouton } from './crouton';
import { groupByStatus, recipeStatus } from './status';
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
    ingredients: [{ order: 1, ingredient: { name: 'Spaghetti' }, quantity: { amount: 200, quantityType: 'GRAM' } }],
    steps: [{ order: 1, step: 'Boil.' }, { order: 0, step: 'Salt water.' }],
    tags: ['dinner'],
  }];
  it('maps fields, orders steps, detects NYT', () => {
    const { recipes } = parseCrouton(sample);
    expect(recipes[0]).toMatchObject({ title: 'Pasta', sourceType: 'nyt', totalMinutes: 30, servings: 4 });
    expect(recipes[0].steps).toEqual(['Salt water.', 'Boil.']);
    expect(recipes[0].ingredients[0]).toEqual({ name: 'Spaghetti', quantity: '200 gram' });
  });
  it('dedupes by title and URL, skips nameless', () => {
    const first = parseCrouton(sample).recipes;
    const res = parseCrouton([...sample, { name: 'pasta' }, {}], first);
    expect(res.duplicates).toBe(2);
    expect(res.skipped).toBe(1);
  });
});
