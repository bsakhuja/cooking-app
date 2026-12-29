import type { CookLogEntry, PlanSlot, Recipe } from './types.js';

/** Generic demo data only. No household details; real data comes from the importer. */
const r = (id: string, title: string, tags: string[], sourceType: Recipe['sourceType'], extra: Partial<Recipe> = {}): Recipe => ({
  id, title, tags, sourceType, ingredients: [{ name: 'Example ingredient', quantity: '1 cup' }], steps: ['Example step.'], ...extra,
});

export const SAMPLE_RECIPES: Recipe[] = [
  r('s1', 'Lemon Roast Chicken', ['chicken', 'winter'], 'nyt', { totalMinutes: 75 }),
  r('s2', 'Garlic Shrimp with Rice', ['shrimp', 'summer'], 'saved', { totalMinutes: 25 }),
  r('s3', 'Braised Tofu with Greens', ['tofu', 'winter'], 'saved', { totalMinutes: 35 }),
  r('s4', 'Chicken and White Bean Stew', ['chicken', 'winter'], 'nyt', { totalMinutes: 60 }),
  r('s5', 'Sheet-Pan Sausage and Squash', ['pork', 'fall'], 'new', { totalMinutes: 45 }),
  r('s6', 'Tomato Tart', ['vegetarian', 'summer'], 'new', { totalMinutes: 50 }),
  r('s7', 'Miso Salmon', ['fish', 'all-year'], 'saved', { totalMinutes: 20 }),
];

export const SAMPLE_LOG: CookLogEntry[] = [
  { id: 'l1', recipeId: 's1', date: '2026-12-01', ratings: { 'Person A': 5, 'Person B': 4 }, wouldRepeat: true },
  { id: 'l2', recipeId: 's2', date: '2026-12-08', ratings: { 'Person A': 4, 'Person B': 4 } },
];

export const SAMPLE_PLAN: PlanSlot[] = [{ date: '2026-12-30', meal: 'dinner', recipeId: 's4' }];
