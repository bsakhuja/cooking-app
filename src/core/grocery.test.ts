import { describe, expect, it } from 'vitest';
import { aisleOf, buildList, DEFAULT_STAPLES, isChecked, isStaple, itemName, parseAmount, plannedRecipes } from './grocery';
import type { Recipe } from './types';

const recipe = (id: string, ingredients: Recipe['ingredients'], servings?: number): Recipe =>
  ({ id, title: id, sourceType: 'saved', ingredients, steps: [], tags: [], servings });
const find = (list: ReturnType<typeof buildList>, key: string) => list.find((i) => i.key === key);

describe('grocery list', () => {
  it('reduces ingredient lines to the thing to buy', () => {
    expect(itemName('large shallot, thinly sliced').name).toBe('shallot');
    expect(itemName('skinless, boneless chicken thighs (about 1 1/4 lb.)').name).toBe('chicken thighs');
    expect(itemName('extra-virgin olive oil, divided, plus more for drizzling').name).toBe('olive oil');
    expect(itemName('dried, stemless porcini mushrooms').name).toBe('dried stemless porcini mushrooms');
    expect(itemName('cloves garlic finely chopped')).toEqual({ name: 'garlic', unit: 'clove' });
    expect(itemName('large garlic cloves')).toEqual({ name: 'garlic', unit: 'clove' });
    expect(itemName('1" piece ginger, peeled')).toEqual({ name: 'ginger', unit: 'piece' });
    expect(itemName('large bunches Swiss chard, preferably rainbow')).toEqual({ name: 'swiss chard', unit: 'bunch' });
    expect(itemName('Diamond Crystal or 1/2 tsp. Morton kosher salt, plus more').name).toBe('salt');
  });
  it('merges across recipes and converts units', () => {
    const list = buildList([
      recipe('a', [{ name: 'garlic cloves, divided', quantity: '6' }, { name: 'olive oil', quantity: '¼ cup' }, { name: 'eggs', quantity: '4' }]),
      recipe('b', [{ name: 'cloves garlic', quantity: '2' }, { name: 'olive oil', quantity: '2 tbsp' }, { name: 'large egg', quantity: '1' }]),
    ], 0, []);
    expect(find(list, 'garlic')).toMatchObject({ amount: '8 cloves', recipes: ['a', 'b'] });
    expect(find(list, 'olive oil')?.amount).toBe('6 tbsp');
    expect(find(list, 'egg')?.amount).toBe('5');
  });
  it('scales to the household servings and leaves unknown servings as written', () => {
    const rice = { name: 'white rice', quantity: '1 cup' };
    expect(find(buildList([recipe('a', [rice], 4)], 6, []), 'white rice')?.amount).toBe('1 ½ cups');
    expect(find(buildList([recipe('a', [rice])], 6, []), 'white rice')?.amount).toBe('1 cup');
    expect(find(buildList([recipe('a', [rice], 4)], 0, []), 'white rice')?.amount).toBe('1 cup');
  });
  it('keeps unlike units apart and reads ranges at the top', () => {
    const list = buildList([recipe('a', [{ name: 'spinach', quantity: '2 bunches' }]), recipe('b', [{ name: 'spinach', quantity: '8-10 oz' }])], 0, []);
    expect(find(list, 'spinach')?.amount).toBe('2 bunches + 10 oz');
    expect(parseAmount('2 ⅓-3 cups')).toMatchObject({ n: 144, family: 'spoon' });
    expect(parseAmount('12-ounce can tomatoes')).toBeUndefined();
  });
  it('reads plural units without doubling the s', () => {
    const amount = (...quantities: string[]) =>
      buildList(quantities.map((quantity, n) => recipe(`r${n}`, [{ name: 'thing', quantity }])), 0, [])[0].amount;
    expect(amount('3 cloves', '6 cloves')).toBe('9 cloves');
    expect(amount('1 piece', '2 pieces')).toBe('3 pieces');
    expect(amount('1 stalk', '2 stalks')).toBe('3 stalks');
    expect(amount('8 ounces', '1 pound')).toBe('1 ½ lb');
    expect(amount('2 liters')).toBe('2 l');
    expect(amount('2 boxes', '1 box')).toBe('3 boxes');
    expect(amount('1 bunch', '2 bunches')).toBe('3 bunches');
    expect(amount('2 large', '1 large')).toBe('3 large');
    expect(amount('8 fl oz')).toBe('8 fl oz');
  });
  it('reads an amount left in the name', () => {
    expect(find(buildList([recipe('a', [{ name: '2 cups flour' }])], 0, []), 'flour')?.amount).toBe('2 cups');
  });
  it('groups by aisle', () => {
    const cases = { 'chicken stock': 'Pantry', 'ground chicken': 'Meat & seafood', 'ground cumin': 'Spices', 'rice vinegar': 'Oils & sauces',
      eggplant: 'Produce', eggs: 'Dairy & eggs', 'black pepper': 'Spices', 'bell peppers': 'Produce', 'corn tortillas': 'Bakery', 'coconut milk': 'Pantry' };
    for (const [name, aisle] of Object.entries(cases)) expect([name, aisleOf(name)]).toEqual([name, aisle]);
  });
  it('marks pantry staples without catching lookalikes', () => {
    for (const n of ['salt', 'ground black pepper', 'salt and black pepper', 'olive oil']) expect([n, isStaple(n, DEFAULT_STAPLES)]).toEqual([n, true]);
    for (const n of ['bell peppers', 'unsalted butter', 'sesame oil', 'watermelon']) expect([n, isStaple(n, DEFAULT_STAPLES)]).toEqual([n, false]);
  });
  it('shops for the planned week only', () => {
    const r = recipe('a', []);
    const slot = (date: string) => ({ date, meal: 'dinner' as const, recipeId: 'a' });
    expect(plannedRecipes('2026-12-28', [slot('2026-12-30'), slot('2027-01-05')], [r])).toHaveLength(1);
  });
  it('unticks an item when the amount changes', () => {
    const marks = [{ key: 'egg', name: 'eggs', amount: '4', checked: true, manual: false }];
    expect(isChecked({ key: 'egg', amount: '4' }, marks)).toBe(true);
    expect(isChecked({ key: 'egg', amount: '6' }, marks)).toBe(false);
  });
});
