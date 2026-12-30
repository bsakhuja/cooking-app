import { describe, expect, it } from 'vitest';
import { ingredientsForStep } from './step-ingredients.js';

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
  it('reads past a second amount left on the name', () => {
    const split = [{ name: 'plus 2 teaspoons honey, preferably clover', quantity: '2 tbsp' }];
    expect(ingredientsForStep('Combine the nuts with 2 tablespoons of the honey.', split)).toHaveLength(1);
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
