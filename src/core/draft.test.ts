import { describe, expect, it } from 'vitest';
import { draftFromRecipe, editRecipe, EMPTY_DRAFT, recipeFromDraft, splitIngredient, insertSection, refreshDraft, samePage } from './draft';
import { bookmarklet, draftFromHash, draftFromJsonLd, jsonLdBlocks } from './recipe-page';

describe('typed recipes', () => {
  it('splits amounts from names', () => {
    expect(splitIngredient('1 1/2 cups flour')).toEqual({ quantity: '1 1/2 cups', name: 'flour' });
    expect(splitIngredient('500g chicken thighs')).toEqual({ quantity: '500g', name: 'chicken thighs' });
    expect(splitIngredient('2 to 3 limes')).toEqual({ quantity: '2 to 3', name: 'limes' });
    expect(splitIngredient('2 large eggs')).toEqual({ quantity: '2', name: 'large eggs' });
    expect(splitIngredient('2-inch piece ginger')).toEqual({ name: '2-inch piece ginger' });
    expect(splitIngredient('Salt')).toEqual({ name: 'Salt' });
    expect(splitIngredient('## Dressing')).toEqual({ name: 'Dressing', section: true });
  });
  it('builds a recipe and drops non-web links', () => {
    const r = recipeFromDraft({ ...EMPTY_DRAFT, title: ' Soup ', sourceUrl: 'javascript:alert(1)', steps: 'Boil\n\n Serve ', tags: 'soup, soup,' }, 'x');
    expect(r).toMatchObject({ id: 'x', title: 'Soup', sourceUrl: undefined, sourceType: 'new', steps: ['Boil', 'Serve'], tags: ['soup'] });
  });
});

describe('editing', () => {
  const original = {
    id: 'a', title: 'Stew', sourceType: 'other' as const, sourceUrl: 'cookbook p. 12',
    ingredients: [{ name: 'Sauce', section: true }, { quantity: '2 fluid_ounce', name: 'stock' }, { quantity: '1 cup', name: 'rice' }],
    steps: ['Brown the meat.\nSet aside.', 'Simmer.'], tags: ['beef, slow'], servings: 0.5,
    rating: 4, markedCooked: true, photoCount: 2,
  };
  it('changes nothing when nothing is typed', () => {
    expect(editRecipe(original, draftFromRecipe(original))).toEqual(original);
  });
  it('keeps untouched lines and everything outside the form', () => {
    const d = draftFromRecipe(original);
    const r = editRecipe(original, { ...d, title: 'Beef stew', ingredients: `${d.ingredients}\n2 carrots`, steps: d.steps.replace('Simmer.', 'Simmer 1 hour.') });
    expect(r).toEqual({
      ...original, title: 'Beef stew',
      ingredients: [...original.ingredients, { quantity: '2', name: 'carrots' }],
      steps: ['Brown the meat.\nSet aside.', 'Simmer 1 hour.'],
    });
  });
  it('clears an emptied field', () => {
    expect(editRecipe(original, { ...draftFromRecipe(original), servings: '', tags: '' })).toMatchObject({ servings: undefined, tags: [] });
  });
});

const ld = JSON.stringify({ '@graph': [{ '@type': 'WebPage' }, {
  '@type': ['Recipe'], name: 'Lemon &amp; Herb Chicken', recipeYield: ['4', '4 servings'], totalTime: 'PT1H5M',
  recipeIngredient: ['1 lb chicken', '1 lemon'],
  recipeInstructions: [{ '@type': 'HowToSection', name: 'Prep', itemListElement: [{ '@type': 'HowToStep', text: 'Zest the lemon.' }] }, { text: '<p>Roast.</p>' }],
}] });

describe('recipe pages', () => {
  const html = `<html><script>var a = '<b>'</script><script type="application/ld+json">${ld}</script></html>`;
  it('reads schema.org data', () => {
    expect(draftFromJsonLd(jsonLdBlocks(html), 'https://www.example.com/r')).toMatchObject({
      title: 'Lemon & Herb Chicken', servings: '4', totalMinutes: '65', sourceName: 'example.com',
      ingredients: '1 lb chicken\n1 lemon', steps: '## Prep\nZest the lemon.\nRoast.',
    });
    expect(draftFromJsonLd(['{bad', '{"@type":"Article"}'], 'https://x.test')).toBeNull();
  });
  it('accepts what the bookmark sends', () => {
    const hash = `#add=${encodeURIComponent(JSON.stringify({ url: 'https://x.test/r', ld: [ld] }))}`;
    expect(draftFromHash(hash)?.title).toBe('Lemon & Herb Chicken');
    expect(draftFromHash('#access_token=abc')).toBeNull();
    expect(() => new Function(bookmarklet('https://app.test').slice('javascript:'.length))).not.toThrow();
  });
});

describe('insertSection', () => {
  it('adds a heading above the cursor line with its name selected', () => {
    const r = insertSection('1 cup flour\n2 eggs', 14);
    expect(r.text).toBe('1 cup flour\n## Section name\n2 eggs');
    expect(r.text.slice(r.start, r.end)).toBe('Section name');
  });
  it('works in an empty box, and a heading with no name is dropped', () => {
    expect(insertSection('', 0).text).toBe('## Section name\n');
    expect(recipeFromDraft({ ...EMPTY_DRAFT, title: 'x', ingredients: '## \n2 eggs' }, 'id').ingredients).toEqual([{ quantity: '2', name: 'eggs' }]);
  });
});

describe('re-import', () => {
  const saved = recipeFromDraft({ ...EMPTY_DRAFT, title: 'My stew', sourceUrl: 'https://example.com/stew', tags: 'winter', notes: 'less salt', servings: '4', ingredients: '1 cup stock', steps: 'Boil' }, 'a');

  it('takes the ingredients, steps and numbers from the page and keeps what the person wrote', () => {
    const next = editRecipe(saved, refreshDraft(saved, { ...EMPTY_DRAFT, title: 'Beef Stew', tags: 'dinner', totalMinutes: '90', ingredients: '2 cups stock\n1 onion', steps: 'Brown\nSimmer' }));
    expect(next).toMatchObject({ id: 'a', title: 'My stew', tags: ['winter'], notes: 'less salt', servings: 4, totalMinutes: 90, steps: ['Brown', 'Simmer'] });
    expect(next.ingredients).toEqual([{ quantity: '2 cups', name: 'stock' }, { quantity: '1', name: 'onion' }]);
  });

  it('keeps what the page no longer lists', () => {
    expect(editRecipe(saved, refreshDraft(saved, EMPTY_DRAFT))).toEqual(saved);
  });

  it('knows a shared link for the page it came from', () => {
    expect(samePage('https://cooking.nytimes.com/recipes/1-stew?smid=ck', 'https://cooking.nytimes.com/recipes/1-stew/')).toBe(true);
    expect(samePage('http://www.example.com/r?utm_source=x#top', 'https://example.com/r')).toBe(true);
    expect(samePage('https://example.com/?p=1', 'https://example.com/?p=2')).toBe(false);
  });
});
