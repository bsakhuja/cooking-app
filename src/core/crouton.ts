import { formatAmount } from './cook.js';
import { SECTION, type Ingredient, type Recipe } from './types.js';

/**
 * Crouton importer, checked against a real export of .crumb files (one JSON object per recipe).
 * Also accepts an array or { recipes: [...] }. Fields are read defensively.
 * Photos are not handled here (they are ~99% of the export size); see data/photos.ts.
 * Re-importing matches on Crouton's uuid and only fills in what an existing recipe is missing, so edits made here stay.
 */
/** A rating in Crouton means the dish has been made. Set false to import ratings without the cooked mark. */
const RATED_COUNTS_AS_COOKED = true;

export interface ImportResult {
  /** Existing recipes that gained a rating from this file. */
  updates: Recipe[];
  recipes: Recipe[];
  skipped: number;
  duplicates: number;
  warnings: string[];
}

const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim() : undefined;
const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? parseFloat(v) : (v as number);
  return typeof n === 'number' && isFinite(n) ? n : undefined;
};

const UNITS: Record<string, string> = {
  ITEM: '', CUP: 'cup', TEASPOON: 'tsp', TABLESPOON: 'tbsp', GRAMS: 'g', KGS: 'kg', OUNCE: 'oz', POUND: 'lb',
  MILLS: 'ml', LITRES: 'l', CAN: 'can', BUNCH: 'bunch', PINCH: 'pinch', PACKET: 'packet',
};
const PLURAL = new Set(['cup', 'can', 'bunch', 'packet']);

function qty(q: any): string | undefined {
  if (!q) return undefined;
  if (typeof q === 'string') return str(q);
  const amounts = [num(q.amount), num(q.secondaryAmount)]
    .filter((n): n is number => n !== undefined && n > 0)
    .sort((a, b) => a - b); // a second amount means a range
  const type = str(q.quantityType);
  let unit = type ? (UNITS[type] ?? type.toLowerCase()) : '';
  if (PLURAL.has(unit) && (amounts.at(-1) ?? 0) > 1) unit += unit === 'bunch' ? 'es' : 's';
  return [amounts.map(formatAmount).join('-'), unit].filter(Boolean).join(' ') || undefined;
}

function ingredient(raw: any): Ingredient | null {
  const name = str(raw?.ingredient?.name) ?? str(raw?.name) ?? (typeof raw === 'string' ? str(raw) : undefined);
  if (!name) return null;
  if (raw?.quantity?.quantityType === 'SECTION') return { name, section: true };
  return { name, quantity: qty(raw?.quantity) };
}

export function sourceTypeOf(url?: string, name?: string): Recipe['sourceType'] {
  const hay = `${url ?? ''} ${name ?? ''}`.toLowerCase();
  if (hay.includes('nytimes.com') || hay.includes('nyt cooking')) return 'nyt';
  return url || name ? 'saved' : 'new';
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const titleOf = (raw: any) => str(raw?.name) ?? str(raw?.title);
const linkOf = (raw: any) => str(raw?.webLink) ?? str(raw?.sourceUrl) ?? str(raw?.url);
const ingredientsOf = (raw: any): Ingredient[] =>
  (Array.isArray(raw?.ingredients) ? raw.ingredients : [])
    .slice()
    .sort((a: any, b: any) => (num(a?.order) ?? 0) - (num(b?.order) ?? 0))
    .map(ingredient)
    .filter((i: Ingredient | null): i is Ingredient => !!i);
// A duplicate has the same title, source and ingredient list: same-named recipes that differ are both kept.
const signature = (title: string, url: string | undefined, ingredients: Ingredient[]) =>
  [norm(title), url ?? '', ingredients.map((i) => norm(i.name)).join(',')].join('|');
const fileSignature = (raw: any) => signature(titleOf(raw) ?? '', linkOf(raw), ingredientsOf(raw));

export function parseCrouton(json: unknown, existing: Recipe[] = []): ImportResult {
  const list: any[] = Array.isArray(json)
    ? json
    : Array.isArray((json as any)?.recipes)
      ? (json as any).recipes
      : json && typeof json === 'object'
        ? [json]
        : [];
  const result: ImportResult = { recipes: [], updates: [], skipped: 0, duplicates: 0, warnings: [] };
  const seen = new Set(existing.flatMap((r) => [r.id, signature(r.title, r.sourceUrl, r.ingredients)]));

  const byId = new Map(existing.map((r) => [r.id, r]));

  // A recipe already imported may have been edited since. Its skipped twins still match the file, not the edit.
  for (const raw of list) if (byId.has(str(raw?.uuid) ?? '')) seen.add(fileSignature(raw));

  for (const raw of list) {
    const title = titleOf(raw);
    if (!title) {
      result.skipped++;
      result.warnings.push('Skipped an entry with no name.');
      continue;
    }
    const sourceUrl = linkOf(raw);
    const steps = (Array.isArray(raw.steps) ? raw.steps : [])
      .slice()
      .sort((a: any, b: any) => (num(a?.order) ?? 0) - (num(b?.order) ?? 0))
      .map((s: any) => {
        const text = str(s?.step) ?? str(s);
        return text && s?.isSection ? SECTION + text : text;
      })
      .filter((s: string | undefined): s is string => !!s);
    const ingredients = ingredientsOf(raw);
    const tags: string[] = [
      ...(Array.isArray(raw.tags) ? raw.tags : []),
      ...(Array.isArray(raw.folders) ? raw.folders : []),
    ]
      .map((t: any) => str(typeof t === 'string' ? t : t?.name))
      .filter((t: string | undefined): t is string => !!t);
    const sourceName = str(raw.sourceName);
    const minutes = (num(raw.duration) ?? 0) + (num(raw.cookingDuration) ?? 0);
    const id = str(raw.uuid) ?? crypto.randomUUID();
    const sig = signature(title, sourceUrl, ingredients);
    const rating = num(raw.rating) || undefined; // Crouton uses 0 for unrated
    const cooked = RATED_COUNTS_AS_COOKED && rating ? true : undefined;
    const before = byId.get(id);
    // Only when it had no rating, so a mark the user removed is not put back.
    if (before && rating && before.rating === undefined)
      result.updates.push({ ...before, rating, markedCooked: before.markedCooked || cooked });
    if (seen.has(id) || seen.has(sig)) {
      result.duplicates++;
      continue;
    }
    seen.add(id).add(sig);
    result.recipes.push({
      id,
      title,
      sourceUrl,
      sourceName,
      sourceType: sourceTypeOf(sourceUrl, sourceName),
      ingredients,
      steps,
      tags: [...new Set(tags)],
      servings: num(raw.serves),
      totalMinutes: minutes || undefined,
      notes: str(raw.notes),
      rating,
      markedCooked: cooked,
    });
  }
  return result;
}
