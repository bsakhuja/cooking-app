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

// A heading left without a name is dropped.
const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter((l) => l && !/^#+$/.test(l));

export const NEW_SECTION = 'Section name';

/** Puts a heading above the line the cursor is on (at the end, if it is on a blank last line), with its name selected. */
export function insertSection(text: string, cursor: number): { text: string; start: number; end: number } {
  const at = text.lastIndexOf('\n', cursor - 1) + 1;
  const lead = cursor === 0 ? 0 : at;
  const next = text.slice(0, lead) + SECTION + NEW_SECTION + '\n' + text.slice(lead);
  const start = lead + SECTION.length;
  return { text: next, start, end: start + NEW_SECTION.length };
}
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

// The form holds one item per line, so line breaks inside one item show as spaces.
const oneLine = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim();
const ingredientLine = (i: Ingredient) => oneLine(i.section ? SECTION + i.name : [i.quantity, i.name].filter(Boolean).join(' '));

export function draftFromRecipe(r: Recipe): Draft {
  return {
    title: r.title,
    sourceUrl: r.sourceUrl ?? '',
    sourceName: r.sourceName ?? '',
    servings: String(r.servings ?? ''),
    totalMinutes: String(r.totalMinutes ?? ''),
    tags: r.tags.join(', '),
    ingredients: r.ingredients.map(ingredientLine).join('\n'),
    steps: r.steps.map(oneLine).join('\n'),
    notes: r.notes ?? '',
  };
}

/**
 * The recipe with the form's changes. A field or line that was not touched keeps its stored value, because
 * turning text back into a recipe can lose detail (an unusual unit, a line break inside a step).
 * Ratings, cooked mark and photos are not in the form, so they carry over.
 */
export function editRecipe(original: Recipe, d: Draft): Recipe {
  const before = draftFromRecipe(original);
  const next = recipeFromDraft(d, original.id);
  const kept = <K extends keyof Draft & keyof Recipe>(k: K) => (d[k] === before[k] ? original[k] : next[k]);
  const keptLines = <T>(k: 'ingredients' | 'steps', items: T[], show: (item: T) => string, read: (line: string) => T) => {
    if (d[k] === before[k]) return items;
    const stored = new Map(items.map((item) => [show(item), item]));
    return lines(d[k]).map((line) => stored.get(line) ?? read(line));
  };
  const sameSource = d.sourceUrl === before.sourceUrl && d.sourceName === before.sourceName;
  return {
    ...original,
    title: next.title,
    sourceUrl: kept('sourceUrl'),
    sourceName: kept('sourceName'),
    sourceType: sameSource ? original.sourceType : next.sourceType,
    ingredients: keptLines('ingredients', original.ingredients, ingredientLine, splitIngredient),
    steps: keptLines('steps', original.steps, oneLine, (line) => line),
    tags: kept('tags'),
    servings: kept('servings'),
    totalMinutes: kept('totalMinutes'),
    notes: kept('notes'),
  };
}

/**
 * A re-import: the page's ingredients, steps, servings and time over the recipe's own. The title, tags and notes
 * are the person's to keep, and anything the page no longer lists stays as it was.
 */
export function refreshDraft(original: Recipe, page: Draft): Draft {
  const d = draftFromRecipe(original);
  return {
    ...d,
    sourceName: d.sourceName || page.sourceName,
    servings: page.servings || d.servings,
    totalMinutes: page.totalMinutes || d.totalMinutes,
    ingredients: page.ingredients || d.ingredients,
    steps: page.steps || d.steps,
  };
}

// Added by whoever shared the link, so two addresses that differ only in these are one page.
const TRACKING = /^(utm_.*|fbclid|gclid|smid|smtyp|ref)$/i;

function pageKey(address: string) {
  if (!URL.canParse(address)) return address;
  const url = new URL(address);
  const host = url.hostname.replace(/^www\./, '');
  for (const name of [...url.searchParams.keys()]) if (TRACKING.test(name) || /(^|\.)nytimes\.com$/.test(host)) url.searchParams.delete(name);
  return host + url.pathname.replace(/\/+$/, '') + url.search;
}

export const samePage = (a: string, b: string) => pageKey(a) === pageKey(b);
