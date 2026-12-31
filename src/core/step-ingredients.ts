/**
 * Guesses which ingredients a step uses by matching words. It will sometimes miss or over-include,
 * so cook mode always keeps the full list one tap away.
 */
import { itemName, singular, cleanName } from './grocery.js';
import type { Ingredient } from './types.js';

export interface StepIngredient {
  ingredient: Ingredient;
  section?: string; // the heading it sits under, to tell two "sugar" lines apart
}

// Last words that say what form something takes, so the word before them also identifies it.
const FORMS = new Set(['extract', 'powder', 'flake', 'seed', 'juice', 'zest', 'paste', 'sauce', 'leaf', 'leave', 'cheese', 'sugar', 'flour', 'syrup', 'vinegar', 'stick',
  'thigh', 'breast', 'fillet', 'drumstick']);
// How something should be when it goes in; it says nothing about what it is.
const STATES = new Set(['cold', 'warm', 'hot', 'optional']);
// Words too vague to identify an ingredient on their own.
const VAGUE = new Set(['ground', 'dried', 'red', 'green', 'white', 'black', 'brown', 'yellow', 'dark', 'light', 'golden', 'sweet', 'hot', 'cold', 'warm',
  'fresh', 'pure', 'plain', 'full-fat', 'all-purpose', 'unsalted', 'salted', 'granulated', 'powdered', 'heavy', 'toasted', 'store-bought', 'optional',
  'package', 'stick', 'piece', 'can', 'inch', 'color', 'more', 'taste', 'serving', 'garnish']);
const GROUPS: Record<string, RegExp> = {
  nut: /\b(almond|pecan|walnut|pistachio|cashew|hazelnut|peanut)/,
  herb: /\b(parsley|cilantro|basil|mint|dill|chive|chervil|tarragon)/,
  spice: /\b(cumin|coriander|cinnamon|cardamom|turmeric|nutmeg|paprika|cayenne|clove|allspice)/,
};

const words = (text: string) => (text.toLowerCase().match(/[a-zà-ÿ]+(?:-[a-zà-ÿ]+)*/g) ?? []).map(singular);
/** Space-padded so that a phrase only matches whole words. */
const line = (list: string[]) => ` ${list.join(' ')} `;

const isHeading = (i: Ingredient) => !!i.section || (!i.quantity && /^for\b|:$/i.test(i.name.trim()));

/** "For the batter:", "Batter" and "Make the batter" all head the same part. */
const part = (heading = '') => words(heading).filter((w) => !['for', 'the', 'make'].includes(w)).join(' ');

/** The things one ingredient line names: "ghee or olive oil" is two. */
function names(raw: string): string[][] {
  const plain = cleanName(raw).replace(/\([^)]*\)?/g, ' ').replace(/^\s*(optional|for garnish)\s*:/i, ' ').replace(/\b(plus|from|for)\b.*$/i, ' ');
  // Commas usually introduce preparation, but a short list ending in "or"/"and" names several things.
  const listed = /^[^,]+(,[^,]+)*\s+(or|and)\s+[^,]+$/i.test(plain) ? plain.split(/,|\bor\b|\band\b/i) : plain.split(/\bor\b|\band\b/i);
  return listed
    .map((part) => {
      const found = words(itemName(part).name).filter((w) => w.length > 2);
      while (found.length > 1 && STATES.has(found[found.length - 1])) found.pop();
      return found;
    })
    .filter((w) => w.length);
}

/** `section` is the step's heading: where ingredients sit under the same one, they win over namesakes elsewhere. */
export function ingredientsForStep(step: string, ingredients: Ingredient[], section?: string): StepIngredient[] {
  let heading: string | undefined;
  const items: (StepIngredient & { names: string[][] })[] = [];
  for (const ingredient of ingredients) {
    if (isHeading(ingredient)) heading = ingredient.name.replace(/:$/, '');
    else items.push({ ingredient, section: heading, names: names(ingredient.name) });
  }
  let text = line(words(step));
  const everything = / (all|remaining) (the )?ingredient /.test(text);
  const found = new Set<number>();

  // Whole names first, longest first, and each is blanked so "cream cheese" is not also "cream".
  const phrases = items.flatMap((item, n) => item.names.filter((w) => w.length > 1)
    // A step often drops the first word: "rice vinegar" for "unseasoned rice vinegar".
    .flatMap((w) => (w.length > 2 && !VAGUE.has(w[w.length - 2]) ? [w, w.slice(-2)] : [w]))
    .map((w) => ({ n, phrase: line(w) })))
    .sort((a, b) => b.phrase.length - a.phrase.length);
  for (const phrase of new Set(phrases.map((p) => p.phrase))) {
    if (!text.includes(phrase)) continue;
    for (const p of phrases) if (p.phrase === phrase) found.add(p.n);
    text = text.split(phrase).join(' | ');
  }

  // Then single words. Where several ingredients end in the same word ("oil"), a qualifier in the step decides.
  const has = (w: string) => text.includes(` ${w} `);
  const all = items.flatMap((item, n) => item.names.map((w) => ({ n, head: w[w.length - 1], mods: w.slice(0, -1).filter((m) => !VAGUE.has(m)) })));
  for (const head of new Set(all.map((a) => a.head))) {
    if (VAGUE.has(head)) continue;
    const same = all.filter((a) => a.head === head);
    if (!has(head)) continue;
    const qualified = same.filter((a) => a.mods.some(has));
    for (const a of qualified.length ? qualified : same) found.add(a.n);
  }
  // "Add the vanilla" for vanilla extract, "add the cardamom" for cardamom pods.
  for (const a of all) if (FORMS.has(a.head) && a.mods.length && has(a.mods[a.mods.length - 1])) found.add(a.n);
  for (const [group, members] of Object.entries(GROUPS)) {
    if (has(group)) items.forEach((item, n) => { if (members.test(item.ingredient.name.toLowerCase())) found.add(n); });
  }

  const own = items.map((item) => !!part(section) && part(item.section) === part(section));
  const heads = (n: number) => items[n].names.map((w) => w[w.length - 1]);
  const ownHeads = new Set([...found].filter((n) => own[n]).flatMap(heads));
  // "All the ingredients" under a heading means that heading's, when it has any.
  const whole = (n: number) => everything && (own[n] || !own.includes(true));
  const elsewhere = (n: number) => !own[n] && heads(n).some((h) => ownHeads.has(h));

  return items.filter((_, n) => whole(n) || (found.has(n) && !elsewhere(n))).map(({ ingredient, section }) => ({ ingredient, section }));
}
