/** A recipe being typed or reviewed: plain text, one ingredient or step per line, "## " starts a section. */
import { LEADING } from './cook.js';
import { sourceTypeOf } from './crouton.js';
import { SECTION, type Ingredient, type Recipe } from './types.js';

export interface Draft {
  title: string;
  sourceUrl: string;
  sourceName: string;
  servings: string;
  totalMinutes: string;
  tags: string; // comma separated
  ingredients: string;
  steps: string;
  notes: string;
}

export const EMPTY_DRAFT: Draft = { title: '', sourceUrl: '', sourceName: '', servings: '', totalMinutes: '', tags: '', ingredients: '', steps: '', notes: '' };

const UNIT = 'cups?|c|teaspoons?|tsps?|tablespoons?|tbsps?|grams?|g|kilograms?|kg|ounces?|oz|pounds?|lbs?|milliliters?|ml|lit(?:er|re)s?|l|cans?|bunch(?:es)?|pinch(?:es)?|packets?|cloves?|sprigs?|stalks?|slices?';
// The unit must end at a space, so "2-inch piece ginger" stays whole.
const UNIT_AFTER = new RegExp(`^(?:\\s*(?:${UNIT})\\.?)?(?=\\s|$)`, 'i');

export function splitIngredient(line: string): Ingredient {
  if (line.startsWith(SECTION)) return { name: line.slice(SECTION.length).trim(), section: true };
  const amount = LEADING.exec(line)?.[0];
  const unit = amount === undefined ? undefined : UNIT_AFTER.exec(line.slice(amount.length))?.[0];
  if (amount === undefined || unit === undefined) return { name: line };
  const quantity = (amount + unit).trim();
  const name = line.slice(amount.length + unit.length).trim();
  return name ? { name, quantity } : { name: line };
}

const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);
const positive = (s: string) => (Number(s) > 0 ? Number(s) : undefined);
const webLink = (s: string) => (/^https?:\/\/\S+$/i.test(s.trim()) ? s.trim() : undefined);

export function recipeFromDraft(d: Draft, id: string = crypto.randomUUID()): Recipe {
  const sourceUrl = webLink(d.sourceUrl);
  const sourceName = d.sourceName.trim() || undefined;
  return {
    id,
    title: d.title.trim(),
    sourceUrl,
    sourceName,
    sourceType: sourceTypeOf(sourceUrl, sourceName),
    ingredients: lines(d.ingredients).map(splitIngredient),
    steps: lines(d.steps),
    tags: [...new Set(d.tags.split(',').map((t) => t.trim()).filter(Boolean))],
    servings: positive(d.servings),
    totalMinutes: positive(d.totalMinutes),
    notes: d.notes.trim() || undefined,
  };
}
