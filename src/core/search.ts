/**
 * Plain-language recipe search: "quick chicken I haven't made, no mushrooms". Rules only, so it is instant and
 * needs no AI service. Whatever it does not recognise stays a word to find in the title, tags or ingredients.
 * The iOS app has the same rules in Search.swift; change them together.
 */
import { isDinner, addDays, type Settings } from './planner.js';
import { recipeStatus, stars } from './status.js';
import { allTags } from './tags.js';
import type { CookLogEntry, PlanSlot, Recipe } from './types.js';

export interface Query {
  text: string; // what was typed, normalised; a title containing it always matches
  maxMinutes?: number;
  status?: 'cooked' | 'not-cooked' | 'planned';
  notSince?: number; // cooked, but not in this many days
  minStars?: number;
  favorite?: boolean;
  dinner?: boolean;
  include: string[][]; // every group must match; a group holds alternatives ("chicken or tofu")
  exclude: string[];
}

/** Lower case, no accents, hyphens as spaces. */
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").replace(/-/g, ' ').replace(/\s+/g, ' ').trim();

const STOP = new Set(('a an the and with for of in on to from that this these those some something anything any i i\'ve we we\'ve my our me us you ' +
  'is are be it im i\'m want need show find give get what can could should make made making cook cooked cooking eat have has had ' +
  'recipe recipes dish dishes meal meals food idea ideas please tonight today night weeknight maybe really very not no nothing ' +
  'but ever never before yet again time under over less than within about around or').split(' '));
const NEGATE = new Set(['no', 'without', 'not', 'except', 'minus', 'excluding']);
const JOIN = new Set(['and', 'or', 'nor']);

export function parseQuery(input: string): Query {
  const text = plain(input);
  const q: Query = { text, include: [], exclude: [] };
  let rest = ` ${text} `.replace(/(?<!\d)\.|\.(?!\d)|[!?;:"()]/g, ' ').replace(/,/g, ' , ').replace(/\s+/g, ' ');
  const take = (pattern: string, found: (m: string[]) => void) => {
    rest = rest.replace(new RegExp(`(?<= )(?:${pattern})(?= )`, 'g'), (...m) => { found(m as string[]); return ','; });
  };

  // "No-bake" and friends are kinds of recipe, not things to leave out. A serving count is not a word to find.
  const kinds: string[][] = [];
  take('no (?:bake|knead|cook|churn|boil)', (m) => kinds.push([m[0]]));
  take('for (?:\\d+|one|two|four|six)(?: people)?(?! (?:minutes?|mins?|hours?|hrs?))', () => {});

  // Time. Only a number with a unit, or a word for speed.
  const limit = (n: number) => { q.maxMinutes = Math.round(Math.min(n, q.maxMinutes ?? Infinity)); };
  const BEFORE = '(?:(?:ready |done )?(?:in |under |within |less than |at most |max |up to |no more than |about ))?';
  take(`${BEFORE}(?:an |one |1 )?hour and a half(?: or less)?`, () => limit(90));
  take(`${BEFORE}(?:a )?half (?:an )?hour(?: or less)?`, () => limit(30));
  take(`${BEFORE}(\\d+(?:\\.\\d+)?|an|one|two) ?(minutes?|mins?|m|hours?|hrs?|h)(?: or less)?`, (m) =>
    limit((m[1] === 'an' || m[1] === 'one' ? 1 : m[1] === 'two' ? 2 : Number(m[1])) * (m[2].startsWith('h') ? 60 : 1)));
  take('quick(?! bread)|fast|speedy', () => limit(30));

  // Cooking history. The negative forms come first, so "haven't made" is not read as "made".
  const made = '(?:made|cooked|tried|had)';
  const never = "(?:(?:that )?(?:(?:i|we) )?(?:(?:have not|haven't|havent|not) (?:ever )?|(?:have |'ve )?never ))";
  take(`${never}${made}(?: (?:it|this|that|these))? (?:in (?:the last )?(?:a |an )?(\\d+)? ?(days?|weeks?|months?|years?)|(?:in )?(?:a while|awhile|ages|forever|a long time)|recently|lately)`, (m) => {
    const unit = !m[2] ? 0 : m[2].startsWith('d') ? 1 : m[2].startsWith('w') ? 7 : m[2].startsWith('m') ? 30 : 365;
    q.notSince = unit ? Number(m[1] ?? 1) * unit : 60;
  });
  take(`${never}${made}(?: before| yet)?|uncooked|untried|(?:something |anything )(?:\\w+ )?new|new (?:recipes?|ones?|ideas?|dishes)|to try`, () => { q.status = 'not-cooked'; });
  take(`(?:(?:that )?(?:i|we)(?:'ve| have)? )?(?:already )?${made} before|(?:i|we)(?:'ve| have)? (?:already )?${made}|already ${made}`, () => { q.status = 'cooked'; });
  take('(?:already )?planned|on (?:the|my|our) (?:plan|menu)', () => { q.status = 'planned'; });

  // Ratings.
  const atLeast = (n: number) => { q.minStars = n; };
  take('(?:at least |rated )?([1-5]) ?(?:\\+ ?)?(?:stars?|★)(?: (?:and up|or more|or better))?(?: rated)?', (m) => atLeast(Number(m[1])));
  take('(?:(?:my|our) )?favou?rites?', () => { q.favorite = true; });
  take('(?:highly|top|best) rated|best|top|loved', () => atLeast(4));

  take('dinners?|suppers?', () => { q.dinner = true; });

  // What is left: words to find, and words to leave out.
  const words = rest.split(' ').filter(Boolean);
  let negating = false;
  let phrase: string[] = [];
  let either = false;
  const leaveOut = () => { if (phrase.length) q.exclude.push(phrase.join(' ')); phrase = []; };
  for (const w of words) {
    if (NEGATE.has(w)) { leaveOut(); negating = true; continue; }
    if (negating) {
      if (w === ',' || JOIN.has(w)) { leaveOut(); continue; }
      if (!STOP.has(w)) { phrase.push(w); continue; }
      if (w === 'any') continue;
      leaveOut();
      negating = false;
    }
    if (w === 'or') { either = q.include.length > 0; continue; }
    if (w === ',' || STOP.has(w)) continue;
    if (either) q.include[q.include.length - 1].push(w);
    else q.include.push([w]);
    either = false;
  }
  leaveOut();
  q.include.push(...kinds);
  return q;
}

/** Words that name a kind of food, for leaving out. A text match, not a dietary guarantee. */
const GROUPS: Record<string, string> = {
  meat: 'chicken|turkey|beef|steak|pork|bacon|sausage|ham|prosciutto|pancetta|chorizo|salami|pepperoni|lamb|veal|venison|duck|meatball',
  seafood: 'fish|salmon|tuna|cod|halibut|tilapia|trout|swordfish|snapper|anchovy|anchovies|sardine|shrimp|prawn|scallop|crab|lobster|mussel|clam|oyster(?! mushroom)|squid|calamari',
  dairy: '(?<!(?:coconut|almond|oat|soy|peanut|cashew) )(?:milk|butter|cream)|buttermilk|cheese|yogurt|yoghurt|ghee|parmesan|mozzarella|ricotta|feta|cheddar|mascarpone',
  nut: 'nut|almond|peanut|walnut|pecan|cashew|pistachio|hazelnut|macadamia|pine ?nut',
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const singular = (w: string) => (/(ss|us)$/.test(w) ? w : /ies$/.test(w) && w.length > 4 ? `${w.slice(0, -3)}y` : /(oes|ches|shes)$/.test(w) ? w.slice(0, -2) : /s$/.test(w) && w.length > 3 ? w.slice(0, -1) : w);
/** The start of a word, so results appear while it is still being typed. */
const starts = (word: string) => new RegExp(`\\b${escape(singular(word))}`);
const whole = (word: string) => {
  const one = singular(word);
  const body = GROUPS[one] ?? (one.endsWith('y') ? `${escape(one.slice(0, -1))}(?:y|ies)` : escape(one));
  return new RegExp(`\\b(?:${body})(?:s|es)?\\b`);
};
// Ingredients name these in passing (stock, fish sauce), so they must be in the title or tags.
const MAIN = new Set(['chicken', 'turkey', 'beef', 'pork', 'lamb', 'fish', 'shellfish', 'vegetarian', 'vegan', 'dessert', 'breakfast', 'drink', 'soup', 'salad', 'bread', 'sauce', 'spring', 'summer', 'fall', 'winter']);

export interface SearchContext {
  log: CookLogEntry[];
  plan: PlanSlot[];
  settings: Settings;
  today: string;
}

export interface Hit { recipe: Recipe; rank: number } // 0 = the title has it, 1 = tags, 2 = ingredients

/** The recipes a query matches. An empty query matches everything. */
export function search(recipes: Recipe[], input: string, ctx: SearchContext): Hit[] {
  const q = parseQuery(input);
  if (!q.text) return recipes.map((recipe) => ({ recipe, rank: 0 }));
  const include = q.include.map((group) => group.map((w) => ({ re: starts(w), main: MAIN.has(singular(w)) })));
  const exclude = q.exclude.map(whole);
  const filtered = q.maxMinutes !== undefined || q.minStars !== undefined || !!q.favorite || q.notSince !== undefined || !!q.status || !!q.dinner || exclude.length > 0;
  const since = q.notSince === undefined ? '' : addDays(ctx.today, -q.notSince);
  const hits: Hit[] = [];
  for (const recipe of recipes) {
    const title = plain(recipe.title);
    // The words as typed, in a title: "dinner rolls" is a name before it is a filter.
    if (title.includes(q.text)) { hits.push({ recipe, rank: 0 }); continue; }
    // A query of nothing but filler words ("the") says nothing yet.
    if (!filtered && !include.length) continue;
    if (q.maxMinutes !== undefined && !(recipe.totalMinutes && recipe.totalMinutes <= q.maxMinutes)) continue;
    const status = recipeStatus(recipe, ctx.log, ctx.plan);
    if (q.status === 'planned' ? !ctx.plan.some((p) => p.recipeId === recipe.id && p.date >= ctx.today) : q.status && (q.status === 'cooked') !== (status === 'cooked')) continue;
    if (since && (status !== 'cooked' || ctx.log.some((e) => e.recipeId === recipe.id && e.date > since))) continue;
    if (q.minStars !== undefined && !((stars(recipe, ctx.log) ?? 0) >= q.minStars)) continue;
    if (q.favorite && !recipe.favorite) continue;
    if (q.dinner && !isDinner(recipe, ctx.settings)) continue;
    if (!include.length && !exclude.length) { hits.push({ recipe, rank: 0 }); continue; }
    const tags = plain(allTags(recipe, ctx.settings.tagRules).join(' , '));
    const ingredients = plain(recipe.ingredients.filter((i) => !i.section).map((i) => i.name).join(' , '));
    if (exclude.some((re) => re.test(title) || re.test(tags) || re.test(ingredients))) continue;
    let rank = 0;
    const all = include.every((group) => {
      const best = Math.min(...group.map(({ re, main }) => (re.test(title) ? 0 : re.test(tags) ? 1 : !main && re.test(ingredients) ? 2 : 3)));
      rank = Math.max(rank, best);
      return best < 3;
    });
    if (all) hits.push({ recipe, rank });
  }
  return hits;
}

const duration = (m: number) => (m % 60 === 0 ? `${m / 60} hr` : m > 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m} min`);

/** How the query was read, for showing under the box. Empty when it is only words to find. */
export function describeQuery(input: string): string[] {
  const q = parseQuery(input);
  return [
    q.dinner && 'dinners',
    q.favorite && 'favorites',
    q.maxMinutes !== undefined && `${duration(q.maxMinutes)} or less (only recipes with a time)`,
    q.status === 'cooked' && 'made before',
    q.status === 'not-cooked' && 'not made yet',
    q.status === 'planned' && 'planned',
    q.notSince !== undefined && `not made in ${q.notSince} days`,
    q.minStars !== undefined && `${q.minStars}★ and up`,
    ...q.exclude.map((w) => `no ${w}`),
  ].filter((x): x is string => !!x);
}
