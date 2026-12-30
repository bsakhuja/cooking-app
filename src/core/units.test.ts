import { describe, expect, it } from 'vitest';
import { formatDuration } from './cook.js';
import { convertText, displayQuantity } from './units.js';

describe('convertText', () => {
  const metric = (t: string, us = true) => convertText(t, 'metric', us);
  const us = (t: string) => convertText(t, 'us');
  it('leaves text alone as written, and leaves spoons alone', () => {
    expect(convertText('2 cups', 'written')).toBe('2 cups');
    expect(metric('1 tbsp oil and 2 tsp salt')).toBe('1 tbsp oil and 2 tsp salt');
  });
  it('converts volumes and weights without crossing between them', () => {
    expect(metric('1 cup')).toBe('240 ml');
    expect(metric('2 lb')).toBe('910 g');
    expect(metric('12-14 oz')).toBe('340–400 g');
    expect(metric('5 pounds')).toBe('2.25 kg');
    expect(us('200 g')).toBe('7 oz');
    expect(us('500 ml')).toBe('2 cups');
    expect(us('80 ml')).toBe('⅓ cup');
    expect(us('1 kg')).toBe('2 ¼ lb');
  });
  it('keeps sentences intact and skips package sizes', () => {
    expect(metric('Press 12–14 oz. extra-firm tofu.')).toBe('Press 340–400 g extra-firm tofu.');
    expect(metric('Add 1½ cups water.')).toBe('Add 350 ml water.');
    expect(metric('2 (14-ounce) cans in a 9-inch pan')).toBe('2 (14-ounce) cans in a 9-inch pan');
  });
  it("uses the recipe's own figure rather than converting beside it", () => {
    expect(metric('Add 1 cup (130 g) pistachios')).toBe('Add 1 cup (130 g) pistachios');
    expect(metric('stir in ½ cup/45 grams coconut')).toBe('stir in ½ cup/45 grams coconut');
    expect(metric('Heat to 350°F (175°C).')).toBe('Heat to 350°F (175°C).');
  });
  it('converts temperatures', () => {
    expect(metric('Heat oven to 425 degrees.')).toBe('Heat oven to 220°C.');
    expect(metric('preheat to 350°.')).toBe('preheat to 175°C.');
    expect(metric('until it reaches 160 degrees')).toBe('until it reaches 70°C');
    expect(metric('heat to 180 degrees', false)).toBe('heat to 180 degrees');
    expect(us('Bake at 180°C')).toBe('Bake at 355°F');
    expect(metric('give it a fast 360-degree spin')).toBe('give it a fast 360-degree spin');
    expect(metric('rotate 180 degrees')).toBe('rotate 180 degrees');
  });
});

describe('displayQuantity', () => {
  it('scales first, then converts', () => {
    expect(displayQuantity('1 cup', 'milk', 2, 'metric')).toBe('470 ml');
    expect(displayQuantity('1 cup', 'brown sugar (packed; 200 g)', 2, 'metric')).toBe('400 g');
    expect(displayQuantity('2', 'eggs', 2, 'metric')).toBe('4');
    expect(displayQuantity(undefined, 'salt', 1, 'metric')).toBeUndefined();
  });
});

it('formats timer lengths', () => {
  expect(formatDuration(5400)).toBe('1 hr 30 min');
  expect(formatDuration(45)).toBe('45 sec');
});

describe('by weight', () => {
  const g = (q: string, name: string, factor = 1) => displayQuantity(q, name, factor, 'grams');
  const oz = (q: string, name: string) => displayQuantity(q, name, 1, 'ounces');
  it('weighs cups and spoons of known ingredients, marked as estimates', () => {
    expect(g('2 cups', 'all-purpose flour')).toBe('≈ 240 g');
    expect(g('1 cup', 'light brown sugar, packed', 2)).toBe('≈ 425 g');
    expect(g('4 tbsp', 'unsalted butter, melted')).toBe('≈ 55 g');
    expect(g('2 tsp', 'baking powder')).toBe('≈ 8 g');
    expect(g('½ cup', 'finely chopped yellow onion')).toBe('≈ 70 g');
    expect(g('1-2 cups', 'whole milk')).toBe('≈ 225–455 g');
    expect(oz('1 cup', 'granulated sugar')).toBe('≈ 7 oz');
  });
  it('keeps the written amount where there is no figure or it is unclear which', () => {
    for (const name of ['toasted sesame oil', 'almond milk', 'ghee or olive oil', 'shredded coconut, sweetened or unsweetened',
      'cooked rice', 'kosher salt', 'yellow onion', 'apple cider', 'coconut sugar', 'rice vinegar']) {
      expect(g('1 cup', name), name).toBe('1 cup');
    }
    expect(oz('1 tsp', 'baking soda')).toBe('1 tsp');
    expect(g('1 cup plus 2 tbsp', 'flour')).toBe('1 cup plus 2 tbsp');
  });
  it('prefers the recipe’s own weight, and converts weights exactly', () => {
    expect(g('1 cup', 'raw pistachios (130 g)')).toBe('130 g');
    expect(g('2 lb', 'carrots')).toBe('910 g');
    expect(oz('200 g', 'sugar')).toBe('7 oz');
  });
  it('leaves volumes in step text alone and still converts temperatures', () => {
    expect(convertText('Add 1 cup stock and 1 lb beef; heat to 350 degrees.', 'grams')).toBe('Add 1 cup stock and 450 g beef; heat to 175°C.');
  });
});
