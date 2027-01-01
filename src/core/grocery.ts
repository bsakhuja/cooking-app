/**
 * The grocery list is derived from the week's planned dinners, so it always matches the plan.
 * Only check-offs and hand-added items are stored (GroceryMark).
 */
import { formatAmount, LEADING, toNumber } from './cook.js';
import { weekDates } from './planner.js';
import type { PlanSlot, Recipe } from './types.js';

export const AISLES = ['Produce', 'Meat & seafood', 'Dairy & eggs', 'Bakery', 'Pantry', 'Oils & sauces', 'Spices', 'Frozen', 'Other'] as const;
export type Aisle = (typeof AISLES)[number];

/** Items assumed to be in the cupboard. A household can change the list in settings. */
export const DEFAULT_STAPLES = ['salt', 'black pepper', 'salt and pepper', 'water', 'olive oil', 'vegetable oil', 'cooking spray'];

export interface GroceryItem {
  key: string; // stable across recipes, used to merge and to remember check-offs
  name: string;
  amount: string; // merged, e.g. "1 ½ cups + 1 lb"; may be empty
  aisle: Aisle;
  staple: boolean;
  recipes: string[]; // titles that need it
}

/** A stored row: a check-off, or an item added by hand. */
export interface GroceryMark {
  key: string;
  name: string;
  amount: string; // what was on the list when it was ticked
  checked: boolean;
  manual: boolean;
}

// Words that describe preparation or size, not what to buy.
const DESCRIPTORS = new Set(('fresh freshly large medium small finely coarsely roughly thinly chopped minced sliced grated peeled ' +
  'skinless boneless bone-in skin-on ripe raw cooked cooled plump trimmed pitted halved smashed divided optional extra-virgin ' +
  'kosher melted softened drained rinsed deveined whole').split(' '));

export function singular(word: string): string {
  if (/(ss|us|is)$/.test(word) || word.length < 4) return word;
  if (/(potato|tomato)es$/.test(word)) return word.slice(0, -2);
  if (/ies$/.test(word)) return `${word.slice(0, -3)}y`;
  if (/(ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (/leaves$/.test(word)) return `${word.slice(0, -3)}f`;
  return word.replace(/s$/, '');
}
const singularLast = (name: string) => name.replace(/\S+$/, singular);

// Imports often leave part of the amount on the name: "2 tbsp" + "plus 2 teaspoons honey", "2" + "to 3 garlic cloves",
// "1" + "15.5-oz. can pinto beans", "5" + "-pound chicken", "2 tbsp" + "of sugar".
const UNIT = String.raw`(?:teaspoons?|tablespoons?|tsps?|tbsps?|cups?|fl\.? ?oz|ounces?|oz|pounds?|lbs?|kilograms?|kg|grams?|g|b|milliliters?|ml|liters?|inch(?:es)?|cm|quarts?|pints?)`;
const LEFTOVERS = [
  // A number only counts when a space follows it or its unit, so "5-spice powder" and "2% milk" stay whole.
  String.raw`^\s*(?:(?:plus|to|or|x|\+)\s*)?[\d½⅓⅔¼¾⅛][\d½⅓⅔¼¾⅛./–-]*(?:\s*-?\s*${UNIT}(?![a-z])\.?|["”])?(?=\s|$)`,
  String.raw`^\s*-\s*${UNIT}(?![a-z])\.?`,
  String.raw`^\s*of\s+`,
  String.raw`^\s*(?:\([^)]*\)|\[[^\]]*\])`,
  String.raw`^[^\p{L}\p{N}(\[]*[^\p{L}\p{N}(\[\s-][^\p{L}\p{N}(\[]*`,
].map((p) => new RegExp(p, 'iu'));

export function cleanName(raw: string): string {
  let name = raw;
  for (let before = ''; before !== name;) {
    before = name;
    for (const leftover of LEFTOVERS) name = name.replace(leftover, '');
  }
  return name.trim();
}

// Words that can stand before a comma without naming a food: "salted, roasted peanuts".
const BEFORE_FOOD = new Set(['dried', 'salted', 'unsalted', 'roasted', 'toasted']);

/** Reduces an ingredient line to the thing to buy: "large shallot, thinly sliced" becomes "shallot". */
export function itemName(raw: string): { name: string; unit?: string } {
  const plain = cleanName(raw)
    .toLowerCase()
    .replace(/\([^)]*\)?/g, ' ')
    .replace(/\b(plus more|or more|or to taste|to taste|for (serving|garnish|drizzling|grilling|the)|as needed|if needed)\b.*/g, ' ');
  // The first comma-separated part that names something; "skinless, boneless chicken thighs" skips "skinless".
  let name = '';
  let before = '';
  for (const part of plain.split(',')) {
    const words = part.split(/\s+/).filter((w) => w && !DESCRIPTORS.has(w));
    name = [before, ...words].join(' ').trim().replace(/^(and|or|of)\s+|\s+(and|or)$/g, '');
    if (words.length && words.every((w) => BEFORE_FOOD.has(w))) before = name;
    else if (words.length) break;
  }
  if (/(diamond crystal|morton).*salt$/.test(name)) return { name: 'salt' };
  const piece = name.match(/^[\d½¼¾/ .-]*(?:-?inch|["”])? *piece (?:of )?(.+)/);
  if (piece) return { name: piece[1], unit: 'piece' };
  name = name.replace(/ (leaves )?with tender stems$/, '');
  const bunch = name.match(/^bunch(?:es)? (?:of )?(.+)/);
  if (bunch) return { name: bunch[1], unit: 'bunch' };
  const clove = name.match(/^cloves? (?:of )?(.*garlic)\b|^(.*garlic) cloves?\b/);
  if (clove) return { name: 'garlic', unit: 'clove' };
  return { name: name || raw.trim().toLowerCase() };
}

// Checked in order, so the specific phrases come before the words inside them.
const AISLE_RULES: [Aisle, RegExp][] = [
  ['Frozen', /\bfrozen\b|ice cream/],
  ['Pantry', /\b(stock|broth|coconut milk|peanut butter|canned|cans?|jars?|tomato paste|dried (porcini|mushroom|fruit|apricot|cranberr))/],
  ['Produce', /\b(lettuce|squash|green beans?|bell peppers?|juice|zest|tofu)\b/],
  ['Oils & sauces', /\b(oil|vinegar|sauce|paste|mustard|mayonnaise|mayo|honey|syrup|ghee|hummus|pico de gallo|tahini|miso|dressing)\b/],
  ['Meat & seafood', /\b(chicken|beef|pork|sausages?|bacon|shrimp|salmon|fish|cod|turkey|lamb|steak|prosciutto|scallops?)\b/],
  ['Spices', /\b(salt|black pepper|white pepper|pepper flakes|red pepper|cumin|coriander|cinnamon|paprika|turmeric|cardamom|cardamon|nutmeg|cayenne|oregano|powder|spices?|seasoning|seeds?|bay lea(f|ves)|anise|dried|ground)\b/],
  ['Bakery', /\b(bread|tortillas?|buns?|pitas?|rolls?|naan|baguette)\b/],
  ['Dairy & eggs', /\b(milk|butter|cheese|yogurt|cream|eggs?|parmesan|feta|ricotta|mozzarella|buttermilk)\b/],
  ['Produce', /\b(onions?|shallots?|scallions?|garlic|ginger|leeks?|potato(es)?|tomato(es)?|carrots?|celery|cucumbers?|peppers?|chiles?|jalape[nñ]os?|mushrooms?|kale|chard|spinach|arugula|endive|cabbage|broccoli|cauliflower|zucchini|eggplant|corn|peas|avocados?|lemons?|limes?|oranges?|apples?|berries|cilantro|parsley|basil|mint|dill|thyme|rosemary|sage|chives|lemongrass|herbs|greens|sprouts|asparagus|fennel|radish(es)?|beets?)\b/],
  ['Pantry', /\b(rice|pasta|noodles?|linguine|spaghetti|flour|sugar|beans?|lentils?|chickpeas?|grains?|oats?|farro|quinoa|nuts?|almonds?|peanuts?|pistachios?|walnuts?|cashews?|dates|olives|pickles|raisins|breadcrumbs|panko)\b/],
];
export const aisleOf = (name: string): Aisle => AISLE_RULES.find(([, re]) => re.test(name))?.[0] ?? 'Other';

const endsWithWords = (name: string, staple: string) => name === staple || name.endsWith(` ${staple}`);
export function isStaple(name: string, staples: string[]): boolean {
  const list = staples.map((s) => singularLast(s.trim().toLowerCase())).filter(Boolean);
  const is = (n: string) => list.some((s) => endsWithWords(singularLast(n), s));
  return is(name) || name.split(' and ').every(is);
}

// unit word -> [family, size in the family's smallest unit]
const UNITS: Record<string, [string, number]> = {
  tsp: ['spoon', 1], teaspoon: ['spoon', 1], tbsp: ['spoon', 3], tablespoon: ['spoon', 3], cup: ['spoon', 48],
  oz: ['weight', 1], ounce: ['weight', 1], lb: ['weight', 16], pound: ['weight', 16],
  g: ['metric', 1], gram: ['metric', 1], kg: ['metric', 1000], kilogram: ['metric', 1000],
  ml: ['liquid', 1], milliliter: ['liquid', 1], millilitre: ['liquid', 1], l: ['liquid', 1000], liter: ['liquid', 1000], litre: ['liquid', 1000],
};
// Counted units, which are pluralised. Any other word after a number is shown as written.
const COUNTED = ['can', 'bunch', 'sprig', 'clove', 'piece', 'pinch', 'packet', 'stalk', 'slice', 'head', 'stick', 'jar', 'bag', 'box', 'dash', 'handful', 'fillet'];

/** "cloves" to "clove", "bunches" to "bunch"; undefined for a word that is not a unit. */
const unitOf = (word: string) => [word, word.replace(/s$/, ''), word.replace(/es$/, '')].find((w) => w in UNITS || COUNTED.includes(w));

interface Amount { n: number; family: string }
/** Reads "1 ½ cups" or "4-6"; a range counts as its upper end, so there is enough. */
export function parseAmount(quantity: string): (Amount & { rest: string }) | undefined {
  const m = quantity.match(LEADING);
  if (!m || /^-[a-z]/i.test(quantity.slice(m[0].length))) return undefined; // "12-ounce can"
  const n = toNumber(m[3] ?? m[1]);
  const after = quantity.slice(m[0].length).trim();
  const word = after.match(/^[a-z]+/i)?.[0] ?? '';
  const unit = unitOf(word.toLowerCase()) ?? '';
  const rest = after.slice(word.length).trim();
  if (UNITS[unit]) return { n: n * UNITS[unit][1], family: UNITS[unit][0], rest };
  if (unit) return { n, family: unit, rest };
  return { n, family: '', rest: after };
}

const plural = (n: number, unit: string) => (n > 1 ? `${unit}${/(ch|sh|x)$/.test(unit) ? 'es' : 's'}` : unit);
function formatTotal({ n, family }: Amount): string {
  if (family === 'spoon') {
    // Cups for a quarter or third of a cup and for anything large; "6 tbsp" reads better than "0.38 cup".
    if (n >= 48 || (n >= 12 && (n % 12 === 0 || n % 16 === 0))) return `${formatAmount(n / 48)} ${plural(n / 48, 'cup')}`;
    return n >= 3 ? `${formatAmount(n / 3)} tbsp` : `${formatAmount(n)} tsp`;
  }
  if (family === 'weight') return n >= 16 ? `${formatAmount(n / 16)} lb` : `${formatAmount(n)} oz`;
  if (family === 'metric') return n >= 1000 ? `${formatAmount(n / 1000)} kg` : `${formatAmount(n)} g`;
  if (family === 'liquid') return n >= 1000 ? `${formatAmount(n / 1000)} l` : `${formatAmount(n)} ml`;
  if (!family) return formatAmount(n);
  return `${formatAmount(n)} ${COUNTED.includes(family) ? plural(n, family) : family}`;
}

/** How much to multiply a recipe by to feed the household. Unknown on either side means as written. */
export const scaleFor = (recipe: Recipe, servings: number) =>
  servings > 0 && recipe.servings ? servings / recipe.servings : 1;

/**
 * The scale for a dinner, in portions: `atHome` is the whole household, `inHome` those eating that night and
 * `extra` the guests. With a servings setting, that is the whole household's amount. Without one, a full table
 * leaves the recipe as written until the people eating outnumber what it serves; with people missing, the
 * recipe as written counts as the whole household and shrinks to match, to the next quarter.
 */
export function autoFactor(recipe: Recipe, servings: number, extra: number, atHome: number, inHome = atHome): number {
  const missing = inHome < atHome;
  if ((!extra && !missing) || !recipe.servings) return scaleFor(recipe, servings);
  if (servings) return (servings * (atHome ? inHome / atHome : 1) + extra) / recipe.servings;
  const people = inHome + extra;
  if (!missing) return Math.max(1, people / recipe.servings);
  const factor = people < atHome ? people / atHome : Math.max(1, people / recipe.servings);
  return Math.max(0.25, Math.ceil(factor * 4) / 4);
}

/** The dinners and lunches planned in a week that the list shops for. Leftovers need no shopping. */
export const plannedRecipes = (start: string, plan: PlanSlot[], recipes: Recipe[]): Recipe[] =>
  plannedMeals(start, plan, recipes).map((m) => m.recipe);

export function plannedMeals(start: string, plan: PlanSlot[], recipes: Recipe[]): (PlanSlot & { recipe: Recipe })[] {
  const dates = new Set(weekDates(start));
  const byId = new Map(recipes.map((r) => [r.id, r]));
  return plan
    .filter((s) => dates.has(s.date) && !s.leftoverOf)
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((s) => {
      const recipe = byId.get(s.recipeId);
      return recipe ? [{ ...s, recipe }] : [];
    });
}

/** `factors` overrides the scale of each planned recipe, in the same order. */
export function buildList(planned: Recipe[], servings: number, staples: string[], factors: number[] = []): GroceryItem[] {
  const items = new Map<string, { item: GroceryItem; totals: Map<string, number>; loose: string[] }>();
  for (const [n, recipe] of planned.entries()) {
    const factor = factors[n] ?? scaleFor(recipe, servings);
    for (const ing of recipe.ingredients) {
      if (ing.section) continue;
      // Some imports leave the amount at the start of the name.
      const inName = ing.quantity ? undefined : parseAmount(ing.name);
      const { name, unit } = itemName(inName ? inName.rest : ing.name);
      const key = singularLast(name);
      let entry = items.get(key);
      if (!entry) {
        entry = { item: { key, name, amount: '', aisle: aisleOf(name), staple: isStaple(name, staples), recipes: [] }, totals: new Map(), loose: [] };
        items.set(key, entry);
      }
      if (!entry.item.recipes.includes(recipe.title)) entry.item.recipes.push(recipe.title);
      const parsed = inName ?? (ing.quantity ? parseAmount(ing.quantity) : undefined);
      if (!parsed) {
        if (ing.quantity) entry.loose.push(ing.quantity);
        continue;
      }
      // Words left after the number ("2 large") stay in the unit, so unlike things are not added together.
      const family = parsed.family === '' ? (unit ?? (ing.quantity ? parsed.rest : '')) : parsed.family;
      entry.totals.set(family, (entry.totals.get(family) ?? 0) + parsed.n * factor);
    }
  }
  return [...items.values()]
    .map(({ item, totals, loose }) => ({
      ...item,
      amount: [...[...totals].map(([family, n]) => formatTotal({ n, family })), ...loose].join(' + '),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** A tick only holds while the amount is unchanged: if the plan now needs more, it shows up again. */
export const isChecked = (item: { key: string; amount: string }, marks: GroceryMark[]) =>
  marks.some((m) => m.key === item.key && m.checked && m.amount === item.amount);
