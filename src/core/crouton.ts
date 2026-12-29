import type { Ingredient, Recipe } from './types';

/**
 * Crouton importer. UNVERIFIED: written from the publicly known shape of Crouton's
 * .crumb / "Export Recipes" JSON (name, ingredients[{ingredient:{name}, quantity:{amount,quantityType}}],
 * steps[{step,isSection}], webLink, sourceName, serves, duration, tags, folderIDs).
 * No real export file has been seen yet, so every field is read defensively and
 * unknown shapes are skipped with a warning rather than throwing.
 * Accepts: a JSON array of recipes, a single recipe object, or { recipes: [...] }.
 */
export interface ImportResult {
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

function qty(q: any): string | undefined {
  if (!q) return undefined;
  if (typeof q === 'string') return str(q);
  const amount = num(q.amount);
  const unit = str(q.quantityType);
  const parts = [amount !== undefined ? String(amount) : undefined, unit && unit !== 'ITEM' ? unit.toLowerCase() : undefined];
  return parts.filter(Boolean).join(' ') || undefined;
}

function ingredient(raw: any): Ingredient | null {
  const name = str(raw?.ingredient?.name) ?? str(raw?.name) ?? (typeof raw === 'string' ? str(raw) : undefined);
  return name ? { name, quantity: qty(raw?.quantity) } : null;
}

export function sourceTypeOf(url?: string, name?: string): Recipe['sourceType'] {
  const hay = `${url ?? ''} ${name ?? ''}`.toLowerCase();
  if (hay.includes('nytimes.com') || hay.includes('nyt cooking')) return 'nyt';
  return url || name ? 'saved' : 'new';
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function parseCrouton(json: unknown, existing: Recipe[] = []): ImportResult {
  const list: any[] = Array.isArray(json)
    ? json
    : Array.isArray((json as any)?.recipes)
      ? (json as any).recipes
      : json && typeof json === 'object'
        ? [json]
        : [];
  const result: ImportResult = { recipes: [], skipped: 0, duplicates: 0, warnings: [] };
  const seen = new Set(existing.flatMap((r) => [norm(r.title), r.sourceUrl ?? ''].filter(Boolean)));

  for (const raw of list) {
    const title = str(raw?.name) ?? str(raw?.title);
    if (!title) {
      result.skipped++;
      result.warnings.push('Skipped an entry with no name.');
      continue;
    }
    const sourceUrl = str(raw.webLink) ?? str(raw.sourceUrl) ?? str(raw.url);
    // Dedupe by title and by source URL (spec section 7).
    if (seen.has(norm(title)) || (sourceUrl && seen.has(sourceUrl))) {
      result.duplicates++;
      continue;
    }
    seen.add(norm(title));
    if (sourceUrl) seen.add(sourceUrl);

    const steps = (Array.isArray(raw.steps) ? raw.steps : [])
      .slice()
      .sort((a: any, b: any) => (num(a?.order) ?? 0) - (num(b?.order) ?? 0))
      .map((s: any) => str(s?.step) ?? str(s))
      .filter((s: string | undefined): s is string => !!s);
    const ingredients = (Array.isArray(raw.ingredients) ? raw.ingredients : [])
      .slice()
      .sort((a: any, b: any) => (num(a?.order) ?? 0) - (num(b?.order) ?? 0))
      .map(ingredient)
      .filter((i: Ingredient | null): i is Ingredient => !!i);
    const tags: string[] = [
      ...(Array.isArray(raw.tags) ? raw.tags : []),
      ...(Array.isArray(raw.folders) ? raw.folders : []),
    ]
      .map((t: any) => str(typeof t === 'string' ? t : t?.name))
      .filter((t: string | undefined): t is string => !!t);
    if (Array.isArray(raw.folderIDs) && raw.folderIDs.length)
      result.warnings.push(`"${title}": folderIDs present but folder names not resolved (format unverified).`);

    const sourceName = str(raw.sourceName);
    const minutes = (num(raw.duration) ?? 0) + (num(raw.cookingDuration) ?? 0);
    result.recipes.push({
      id: str(raw.uuid) ?? crypto.randomUUID(),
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
    });
  }
  return result;
}
