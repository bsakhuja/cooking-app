/**
 * Reads recipe files exported by other apps into the shape parseCrouton accepts, so duplicates,
 * tags and photos work the same whatever the file came from.
 *
 * Crouton (.crumb) passes through. Paprika (.paprikarecipes) is a zip of gzipped JSON.
 * Mela (.melarecipe, .melarecipes) is JSON, or a zip of it. Other .json may be schema.org Recipe data.
 */
import { splitIngredient } from './draft.js';
import { draftFromJsonLd } from './recipe-page.js';
import { SECTION } from './types.js';

export const RECIPE_FILES = '.crumb,.paprikarecipes,.paprikarecipe,.melarecipes,.melarecipe,.json,application/json';

type Raw = Record<string, any>;

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const isLink = (s: string) => /^https?:\/\/\S+$/i.test(s);

async function inflate(bytes: Uint8Array<ArrayBuffer>, format: CompressionFormat): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The files inside a zip, one at a time. Reads the directory at the end; no zip64 or encryption. */
async function* unzip(bytes: Uint8Array<ArrayBuffer>) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('Not a zip file');
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    // Folders, and the extra entries macOS adds when it zips.
    if (name.endsWith('/') || /(^|\/)(__MACOSX|\._)/.test(name)) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.slice(start, start + size);
    if (method !== 0 && method !== 8) throw new Error('Unsupported zip file');
    yield method === 8 ? await inflate(data, 'deflate-raw') : data;
  }
}

/** The same recipe gets the same id every time it is read, so importing a file again adds nothing twice. */
async function stableId(key: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  const hex = [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

/** "1 hr 30 min", "45 minutes" or a bare "20", in minutes. */
export function minutesIn(v: unknown): number {
  const s = str(v).toLowerCase();
  const hours = /(\d+(?:\.\d+)?)\s*h/.exec(s)?.[1];
  const mins = /(\d+)\s*m/.exec(s)?.[1];
  if (hours === undefined && mins === undefined) return /^\d+$/.test(s) ? Number(s) : 0;
  return Math.round(Number(hours ?? 0) * 60) + Number(mins ?? 0);
}

// One item per line. A line starting with # is a section heading.
const lines = (v: unknown) =>
  str(v).split('\n').map((l) => l.trim().replace(/^#+\s*/, SECTION)).filter((l) => l && l !== SECTION.trim());

const ingredients = (items: string[]) =>
  items.map((line) => {
    const { name, quantity, section } = splitIngredient(line);
    return { name, quantity: section ? { quantityType: 'SECTION' } : quantity };
  });

const steps = (items: string[]) =>
  items.map((line) => (line.startsWith(SECTION) ? { step: line.slice(SECTION.length), isSection: true } : { step: line }));

interface Fields {
  key: string;
  title: string;
  ingredients: string[];
  steps: string[];
  link: string;
  source?: string;
  tags: unknown;
  servings: string;
  minutes: number;
  notes: string;
  rating?: unknown;
  images: unknown[];
}

const raw = async (f: Fields): Promise<Raw> => {
  const link = isLink(f.link) ? f.link : '';
  return {
    uuid: await stableId(f.key),
    name: f.title,
    ingredients: ingredients(f.ingredients),
    steps: steps(f.steps),
    webLink: link,
    sourceName: f.source || (link ? new URL(link).hostname.replace(/^www\./, '') : f.link),
    tags: Array.isArray(f.tags) ? f.tags : [],
    serves: /\d+/.exec(f.servings)?.[0],
    duration: f.minutes,
    notes: f.notes,
    rating: f.rating,
    images: f.images.filter((i) => typeof i === 'string' && i),
  };
};

const fromPaprika = (r: Raw) =>
  raw({
    key: `paprika:${str(r.uid) || str(r.name) + str(r.ingredients)}`,
    title: str(r.name),
    ingredients: lines(r.ingredients),
    steps: lines(r.directions),
    link: str(r.source_url),
    source: str(r.source),
    tags: r.categories,
    servings: str(r.servings),
    minutes: minutesIn(r.total_time) || minutesIn(r.prep_time) + minutesIn(r.cook_time),
    notes: [str(r.description), str(r.notes)].filter(Boolean).join('\n\n'),
    rating: r.rating,
    images: [r.photo_data],
  });

const fromMela = (r: Raw) =>
  raw({
    key: `mela:${str(r.id) || str(r.title) + str(r.ingredients)}`,
    title: str(r.title),
    ingredients: lines(r.ingredients),
    steps: lines(r.instructions),
    link: str(r.link),
    tags: r.categories,
    servings: str(r.yield),
    minutes: minutesIn(r.totalTime) || minutesIn(r.prepTime) + minutesIn(r.cookTime),
    notes: [str(r.text), str(r.notes)].filter(Boolean).join('\n\n'),
    images: Array.isArray(r.images) ? r.images : [],
  });

async function fromSchema(item: Raw): Promise<Raw> {
  const url = str(item.url);
  const d = draftFromJsonLd([JSON.stringify(item)], isLink(url) ? url : '');
  if (!d) return {}; // no recipe in it: counted as skipped
  return raw({
    key: `schema:${d.sourceUrl || d.title + d.ingredients}`,
    title: d.title,
    ingredients: lines(d.ingredients),
    steps: lines(d.steps),
    link: d.sourceUrl,
    tags: d.tags.split(', ').filter(Boolean),
    servings: d.servings,
    minutes: Number(d.totalMinutes),
    notes: '',
    images: [],
  });
}

/** The recipes in one file. Throws when the file can't be read. */
export async function recipesInFile(file: { name: string; arrayBuffer(): Promise<ArrayBuffer> }): Promise<Raw[]> {
  const name = file.name.toLowerCase();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const json = (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b));
  const paprika = async (b: Uint8Array<ArrayBuffer>) => fromPaprika(json(await inflate(b, 'gzip')));

  if (name.endsWith('.paprikarecipe')) return [await paprika(bytes)];
  if (name.endsWith('.melarecipe')) return [await fromMela(json(bytes))];
  if (name.endsWith('.paprikarecipes') || name.endsWith('.melarecipes')) {
    const out: Raw[] = [];
    for await (const entry of unzip(bytes)) out.push(name.endsWith('.melarecipes') ? await fromMela(json(entry)) : await paprika(entry));
    return out;
  }
  const data = json(bytes);
  const items: any[] = Array.isArray(data) ? data : (data.recipes ?? [data]);
  return Promise.all(items.map((i) => (i?.['@type'] || i?.['@graph'] || i?.['@context'] ? fromSchema(i) : i)));
}
