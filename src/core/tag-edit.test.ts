import { describe, expect, it } from 'vitest';
import { deleteTag, removeAuto, renameTag, setAuto, tagCounts } from './tag-edit';
import { allTags, autoTags } from './tags';
import type { Recipe } from './types';

const recipe = (id: string, title: string, tags: string[] = [], ingredients: string[] = []): Recipe => ({
  id, title, tags, sourceType: 'new', ingredients: ingredients.map((name) => ({ name })), steps: [],
});
const both = (tags: string[] = []) => recipe('a', 'Chicken and Shrimp', tags);
const after = (r: Recipe, change: { recipes: { id: string; tags: string[] }[] }) =>
  ({ ...r, tags: change.recipes.find((x) => x.id === r.id)?.tags ?? r.tags });

describe('keeping and removing automatic tags', () => {
  it('keeps the other suggestions when one is kept', () => {
    expect(allTags(both(['Chicken']))).toEqual(['Chicken', 'Shellfish']);
    expect(allTags(both(['Turkey']))).toEqual(['Turkey']);
  });

  it('removes a tag from one recipe only', () => {
    const rules = removeAuto({}, 'a', 'shellfish');
    expect(autoTags(both(), rules)).toEqual(['Chicken']);
    expect(autoTags({ ...both(), id: 'b' }, rules)).toEqual(['Chicken', 'Shellfish']);
  });
});

describe('changing tags everywhere', () => {
  it('renames hand-set and automatic tags together, merging into an existing one', () => {
    const list = [recipe('h', 'Soup', ['chicken']), recipe('t', 'Turkey Burgers', ['poultry']), both()];
    const change = renameTag(list, {}, 'Chicken', 'Poultry');
    expect(change.recipes).toEqual([{ id: 'h', tags: ['poultry'] }]);
    expect(autoTags(both(), change.rules)).toEqual(['poultry', 'Shellfish']);
    expect(tagCounts(list.map((r) => after(r, change)), change.rules).find((c) => c.tag === 'poultry')?.count).toBe(3);
  });

  it('can rename a renamed tag again', () => {
    const once = renameTag([both()], {}, 'Shellfish', 'Seafood').rules;
    expect(autoTags(both(), renameTag([both()], once, 'Seafood', 'Shrimp').rules)).toEqual(['Chicken', 'Shrimp']);
  });

  it('deletes a tag and stops adding it', () => {
    const r = both(['chicken', 'favorite']);
    const change = deleteTag([r], {}, 'Chicken');
    expect(change.recipes).toEqual([{ id: 'a', tags: ['favorite'] }]);
    expect(allTags(after(r, change), change.rules)).toEqual(['favorite', 'Shellfish']);
  });

  it('switches an automatic tag off and on', () => {
    const off = setAuto({}, 'Shellfish', false);
    expect(autoTags(both(), off)).toEqual(['Chicken']);
    expect(autoTags(both(), setAuto(off, 'Shellfish', true))).toEqual(['Chicken', 'Shellfish']);
  });
});
