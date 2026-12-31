import { describe, expect, it } from 'vitest';
import { cookLines } from './cook.js';
import { ingredientMentions, ingredientsForStep, shortName } from './step-ingredients.js';

// Made-up ingredient lines in the styles that imports produce.
const list = [
  { name: 'For the base' },
  { name: 'large eggs, room temperature', quantity: '3' },
  { name: 'cream cheese, softened', quantity: '8 oz' },
  { name: 'heavy cream', quantity: '½ cup' },
  { name: 'sugar, divided', quantity: '1 cup' },
  { name: 'vanilla extract', quantity: '1 tsp' },
  { name: 'raw pecans (100 g)', quantity: '1 cup' },
  { name: 'For the sauce:' },
  { name: 'ghee or olive oil', quantity: '2 tbsp' },
  { name: 'toasted sesame oil', quantity: '1 tsp' },
  { name: 'garlic cloves, finely chopped', quantity: '4' },
  { name: 'fresh lemon juice', quantity: '1 tbsp' },
  { name: '🌱 chia seeds', quantity: '2 tbsp' },
  { name: 'cumin seeds', quantity: '1 tsp' },
  { name: 'sugar', quantity: '2 tbsp' },
];
const match = (step: string) => ingredientsForStep(step, list).map((x) => x.ingredient.name);

describe('ingredientsForStep', () => {
  it('matches plurals and words after preparation is stripped', () => {
    expect(match('Whisk the egg and mince the garlic.')).toEqual(['large eggs, room temperature', 'garlic cloves, finely chopped']);
  });
  it('does not take "cream cheese" to mean cream', () => {
    expect(match('Beat the cream cheese until smooth.')).toEqual(['cream cheese, softened']);
  });
  it.each([
    ['plus 2 teaspoons honey, preferably clover', 'Stir in the honey.'],
    ['to 6 bone-in, skin-on chicken thighs', 'Brown the chicken.'],
    ['8-oz. skinless, boneless chicken breasts', 'Brown the chicken.'],
    ['1 1/2-lb. skinless, boneless salmon fillet', 'Season the salmon.'],
    ['-pound whole chicken', 'Pat the chicken dry.'],
    ['1b [910 g] boneless chicken breast', 'Brown the chicken.'],
    ['🐔 boneless, skinless chicken thighs', 'Brown the chicken.'],
    ['+1 teaspoon chopped ginger', 'Add the ginger.'],
    ['salted, roasted peanuts', 'Top with peanuts.'],
    ['whole milk cold', 'Pour in the milk.'],
    ['cinnamon stick', 'Add the cinnamon.'],
    ['5-spice powder', 'Add the 5-spice powder.'],
  ])('reads "%s"', (name, step) => {
    expect(ingredientsForStep(step, [{ name, quantity: '1' }])).toHaveLength(1);
  });
  it('uses a qualifier to choose between similar ingredients', () => {
    expect(match('Drizzle with sesame oil.')).toEqual(['toasted sesame oil']);
    expect(match('Heat the oil.')).toEqual(['ghee or olive oil', 'toasted sesame oil']);
    expect(match('Toast the cumin seeds.')).toEqual(['cumin seeds']);
  });
  it('knows short names and groups', () => {
    expect(match('Stir in vanilla.')).toEqual(['vanilla extract']);
    expect(match('Fold in the nuts.')).toEqual(['raw pecans (100 g)']);
  });
  it('lists both of two similar lines with their headings', () => {
    expect(ingredientsForStep('Add the sugar.', list).map((x) => x.section)).toEqual(['For the base', 'For the sauce']);
  });
  it('matches nothing where nothing is named, and everything when asked', () => {
    expect(match('Heat the oven and line a pan.')).toEqual([]);
    expect(match('Blend all the ingredients.')).toHaveLength(13);
  });
});

describe('ingredientsForStep with sections', () => {
  const cake = [
    { name: 'Batter', section: true },
    { name: 'sugar', quantity: '1 cup' },
    { name: 'eggs', quantity: '2' },
    { name: 'For the frosting:' },
    { name: 'powdered sugar', quantity: '2 cups' },
    { name: 'butter', quantity: '4 oz' },
  ];
  const found = (step: string, section?: string) => ingredientsForStep(step, cake, section).map((x) => x.ingredient.name);

  it('prefers the ingredient under the same heading as the step', () => {
    expect(found('Add the sugar.', 'Make the batter')).toEqual(['sugar']);
    expect(found('Add the sugar.', 'Frosting')).toEqual(['powdered sugar']);
    expect(found('Add the sugar.')).toEqual(['sugar', 'powdered sugar']);
  });
  it('still finds an ingredient listed only under another heading', () => {
    expect(found('Beat in the butter.', 'Batter')).toEqual(['butter']);
  });
  it('limits "all the ingredients" to the heading', () => {
    expect(found('Beat all the ingredients.', 'Frosting')).toEqual(['powdered sugar', 'butter']);
  });
});

const cake = [
  { name: 'Batter', section: true },
  { name: 'sugar', quantity: '1 cup' },
  { name: 'cream cheese, softened', quantity: '8 oz' },
  { name: 'Topping', section: true },
  { name: 'sugar', quantity: '2 tbsp' },
  { name: 'heavy cream', quantity: '½ cup' },
  { name: 'walnuts', quantity: '¼ cup' },
];
const shown = (text: string, section?: string) => ingredientMentions(text, cake, section)
  .map((m) => [text.slice(m.start, m.end), ...m.ingredients.map((i) => `${i.ingredient.quantity} ${i.section}`)]);

it('marks the words that name an ingredient, with every line it is listed on', () => {
  expect(shown('Beat the Cream Cheese with the cream.')).toEqual([['Cream Cheese', '8 oz Batter'], ['cream', '½ cup Topping']]);
  expect(shown('Scatter over the nuts.')).toEqual([['nuts', '¼ cup Topping']]);
  expect(shown('Add the sugar.')).toEqual([['sugar', '1 cup Batter', '2 tbsp Topping']]);
  expect(shown('Sprinkle with sugar.', 'Topping')).toEqual([['sugar', '2 tbsp Topping', '1 cup Batter']]);
  expect(shown('Bake for 20 minutes.')).toEqual([]);
});

it('splits a step into sentences', () => {
  const lines = (text: string) => cookLines(text).map((l) => text.slice(l.start, l.end));
  expect(lines('Melt the butter. Add 12 oz. tofu, e.g. Firm. Bake at 350°F. Cool.')).toEqual(['Melt the butter.', 'Add 12 oz. tofu, e.g. Firm.', 'Bake at 350°F.', 'Cool.']);
  expect(lines('Stir (do not boil. Ever) until thick. (See notes.) Serve ')).toEqual(['Stir (do not boil. Ever) until thick.', '(See notes.)', 'Serve']);
  expect(lines('Simmer for 1.5 hours')).toEqual(['Simmer for 1.5 hours']);
});

it('keeps any amount left on a short name', () => {
  expect(shortName('unsalted butter, melted')).toBe('unsalted butter');
  expect(shortName('garlic cloves, minced')).toBe('garlic cloves');
  expect(shortName('plus 2 teaspoons honey')).toBe('plus 2 teaspoons honey');
});
