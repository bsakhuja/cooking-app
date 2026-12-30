/** Reads the schema.org Recipe data that most recipe sites embed as JSON-LD. */
import { EMPTY_DRAFT, type Draft } from './draft.js';
import { SECTION } from './types.js';

/** Contents of each JSON-LD script tag. Scans with indexOf so a hostile page cannot make it slow. */
export function jsonLdBlocks(html: string): string[] {
  return html.split(/<script(?=[\s>])/i).slice(1).flatMap((part) => {
    const open = part.indexOf('>');
    const close = part.search(/<\/script/i);
    return open >= 0 && close > open && /application\/ld\+json/i.test(part.slice(0, open)) ? [part.slice(open + 1, close)] : [];
  });
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', deg: '°', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };

function text(v: unknown): string {
  if (typeof v !== 'string') return typeof v === 'number' ? String(v) : '';
  return v
    .replace(/<[^<>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e: string) => {
      if (e[0] !== '#') return NAMED[e.toLowerCase()] ?? m;
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return code <= 0x10ffff ? String.fromCodePoint(code) : m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);

function find(node: any, depth = 0): any {
  if (!node || typeof node !== 'object' || depth > 6) return null;
  if (list(node['@type']).includes('Recipe')) return node;
  for (const child of Array.isArray(node) ? node : [node['@graph'], node.mainEntity]) {
    const found = find(child, depth + 1);
    if (found) return found;
  }
  return null;
}

/** Instructions come as one string, strings, HowToStep objects, or HowToSections of them. */
function steps(v: unknown, depth = 0): string[] {
  if (depth > 4) return [];
  if (typeof v === 'string') return v.split(/\n|<\/(?:p|li)>|<br\s*\/?>/i).map(text).filter(Boolean);
  return list(v).flatMap((s: any) => {
    if (typeof s === 'string') return steps(s, depth + 1);
    if (s?.itemListElement) {
      const name = text(s.name);
      return [...(name ? [SECTION + name] : []), ...steps(s.itemListElement, depth + 1)];
    }
    const one = text(s?.text ?? s?.name);
    return one ? [one] : [];
  });
}

/** "PT1H30M" to 90. */
function minutes(v: unknown): number {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/i.exec(text(v));
  return m ? Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

export function draftFromJsonLd(blocks: string[], url: string): Draft | null {
  for (const block of blocks) {
    let data: unknown;
    try {
      // oxlint-disable-next-line no-control-regex
      data = JSON.parse(block.replace(/[\u0000-\u001f]+/g, ' ')); // some sites leave raw newlines in strings
    } catch {
      continue;
    }
    const r = find(data);
    if (!r || !text(r.name)) continue;
    const total = minutes(r.totalTime) || minutes(r.prepTime) + minutes(r.cookTime);
    return {
      ...EMPTY_DRAFT,
      title: text(r.name),
      sourceUrl: url,
      sourceName: URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : '',
      servings: list(r.recipeYield).map((y) => /\d+/.exec(text(y))?.[0]).find(Boolean) ?? '',
      totalMinutes: total ? String(total) : '',
      tags: [...list(r.recipeCategory), ...list(r.recipeCuisine)].map(text).filter(Boolean).join(', '),
      ingredients: list(r.recipeIngredient ?? r.ingredients).map(text).filter(Boolean).join('\n'),
      steps: steps(r.recipeInstructions).join('\n'),
    };
  }
  return null;
}

/** The "Save recipe" bookmark opens the app at #add=<the page's address and JSON-LD>. */
export function draftFromHash(hash: string): Draft | null {
  if (!hash.startsWith('#add=')) return null;
  try {
    const { url, ld } = JSON.parse(decodeURIComponent(hash.slice(5)));
    return draftFromJsonLd(ld, String(url)) ?? { ...EMPTY_DRAFT, sourceUrl: String(url) };
  } catch {
    return null;
  }
}

export const bookmarklet = (app: string) =>
  `javascript:(()=>{const ld=[...document.querySelectorAll('script[type="application/ld+json"]')].map(s=>s.textContent).filter(t=>t.includes('Recipe'));location.href=${JSON.stringify(app)}+'/#add='+encodeURIComponent(JSON.stringify({url:location.href,ld}))})()`;
