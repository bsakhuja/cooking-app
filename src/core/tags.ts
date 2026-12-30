/**
 * Automatic tags, worked out from a recipe's title and ingredients each time it is read. Nothing is stored:
 * recipes.tags holds only hand-set and imported tags, so these can never overwrite them, new recipes get them
 * at once, and changing a rule retags the whole library. Plain word matching, so expect some misses.
 *
 * A hand-set tag of one kind (say the protein) replaces the automatic ones of that kind, unless it is one of
 * them: keeping a suggestion leaves the others in place. TagRules holds what the household turned off or renamed.
 */
import type { Recipe } from './types.js';

type Rules = [tag: string, words: RegExp][];
const any = (words: string) => new RegExp(`\\b(?:${words})\\b`, 'i');

const PROTEINS: Rules = [
  ['Chicken', any('chicken|drumsticks?|poussin')],
  ['Turkey', any('turkey')],
  ['Beef', any('beef|(?<!(tuna|salmon|swordfish|fish|cauliflower|cabbage|tofu|mushroom|ham|pork|lamb|turkey) )steaks?|brisket|short ribs?|sirloin|ribeye|flank|cheeseburgers?')],
  ['Pork', any('pork|bacon|sausages?|ham|prosciutto|pancetta|chorizo|spare ?ribs|baby back ribs|carnitas|salami|pepperoni')],
  ['Lamb', any('lamb')],
  ['Fish', any('fish|salmon|tuna|cod|halibut|tilapia|trout|mahi[- ]mahi|swordfish|snapper|branzino|sea bass|mackerel|sardines?')],
  ['Shellfish', any('shrimp|prawns?|scallops?(?! potato)|crab|lobster|mussels?|clams?|oysters?|calamari|squid')],
  ['Tofu', any('tofu|tempeh|seitan')],
];
// Only when the title says so: beans and eggs are in too many recipes that are not built around them.
const TITLE_PROTEINS: Rules = [
  ['Beans', any('beans?(?! sprouts?)|chickpeas?|lentils?|dal|dhal|chana|rajma|falafel|hummus')],
  ['Eggs', any('eggs?|omelett?es?|frittatas?|shakshuka')],
];
// "Vegetable or chicken stock", "fish sauce", "bacon fat": the recipe is not built around these.
const SEASONING = /\b(broth|stock|bouillon|sauce|fat|drippings|grease|seasoning|base|flavor(ed|ing)?|rub|spice)\b/i;
// Anything here means a recipe is not vegetarian.
const ANIMAL = any('chicken|turkey|beef|steaks?|pork|bacon|sausages?|ham|prosciutto|pancetta|chorizo|salami|pepperoni|lamb|veal|venison|duck|meat|meatballs?|ribs?|brisket|sirloin|flank|hot dogs?|fish|salmon|tuna|cod|halibut|tilapia|trout|anchov(y|ies)|sardines?|shrimp|prawns?|scallops?|crab|lobster|mussels?|clams?|oysters?|calamari|squid|octopus|gelatin|lard|suet|bone broth|worcestershire|dashi|bonito|mahi|swordfish|snapper|branzino|sea bass|mackerel');
const NOT_ANIMAL = /\b(vegetarian|vegan|plant[- ]based|meatless|impossible|beyond)\s+[\w-]+( sauce| broth| stock)?|\b(oyster|hen of the woods) mushrooms?|\bbeefsteak tomato(es)?|\bfish[- ]free\b|\bcoconut meat\b/gi;

// A dish name in the title settles it; otherwise two different telltale ingredients are needed.
const CUISINES: [tag: string, dish: RegExp, pantry: string[]][] = [
  ['Italian', any('italian|risotto|lasagn[ae]|carbonara|bolognese|cacio e pepe|amatriciana|puttanesca|gnocchi|parmigiana|parm|piccata|marsala|saltimbocca|osso buco|bruschetta|caprese|minestrone|focaccia|tiramisu|panna cotta|cacciatore|pesto|arrabb?iata|arancini|polenta|biscotti'),
    ['parmesan|parmigiano|pecorino', 'mozzarella|ricotta|mascarpone', 'basil', 'pasta|spaghetti|rigatoni|penne|linguine|orzo', 'prosciutto|pancetta', 'balsamic']],
  ['Mexican', any('mexican|tacos?|enchiladas?|quesadillas?|burritos?|tamales?|pozole|mole|chilaquiles|carnitas|al pastor|tostadas?|fajitas?|guacamole|elote|huevos rancheros|birria'),
    ['tortillas?', 'cilantro', 'jalape[nñ]os?|poblanos?|serranos?|chipotles?', 'cumin', 'queso|cotija', 'limes?', 'salsa|tomatillos?']],
  ['Chinese', any('chinese|sichuan|szechuan|kung pao|mapo|dumplings? in chili|lo mein|chow mein|dan dan|wontons?|char siu|general tso|scallion pancakes?|hot and sour|egg drop'),
    ['shaoxing', 'hoisin', 'sichuan peppercorns?|doubanjiang|fermented black beans?', 'oyster sauce', 'soy sauce', 'five[- ]spice', 'sesame oil']],
  ['Japanese', any('japanese|teriyaki|miso|ramen|udon|soba|katsu|sushi|onigiri|okonomiyaki|yakitori|tempura|donburi'),
    ['mirin', 'sake', 'miso', 'dashi|kombu|bonito', 'nori|furikake', 'soy sauce']],
  ['Korean', any('korean|bibimbap|bulgogi|kimchi|gochujang|tteokbokki|japchae|galbi'),
    ['gochujang', 'gochugaru', 'kimchi', 'sesame oil', 'soy sauce']],
  ['Thai', any('thai|pad see ew|pad kra ?pao|larb|tom (yum|kha)|massaman|panang|satay'),
    ['fish sauce', 'coconut milk', 'curry paste', 'lemongrass|lemon grass', 'thai basil', 'limes?']],
  ['Vietnamese', any('vietnamese|pho|banh mi|bun cha|goi cuon'),
    ['fish sauce', 'rice noodles?|vermicelli|rice paper', 'lemongrass|lemon grass', 'mint', 'limes?']],
  ['Indian', any('indian|tikka|masala|biryani|dal|dhal|paneer|saag|palak|chana|vindaloo|korma|tandoori|samosas?|naan|raita|aloo|butter chicken|pakoras?'),
    ['garam masala', 'turmeric', 'ghee', 'curry leaves|mustard seeds', 'paneer', 'cumin', 'cardamom']],
  ['Mediterranean', any('greek|mediterranean|souvlaki|gyros?|spanakopita|tzatziki|moussaka'),
    ['feta', 'olives?', 'oregano', 'chickpeas?', 'cucumbers?', 'olive oil']],
  ['Middle Eastern', any('shawarma|falafel|hummus|shakshuka|tabbouleh|fattoush|baba ghanoush|kofta|muhammara|labneh'),
    ['tahini', "za'?atar", 'sumac', 'harissa', 'pomegranate', 'halloumi|labneh']],
  ['French', any('french|coq au vin|ratatouille|cassoulet|bourguignon|bouillabaisse|gratin dauphinois|cr[eê]pes?|quiche|ni[cç]oise|clafoutis'),
    ['gruy[eè]re', 'herbes de provence', 'cr[eè]me fra[iî]che', 'tarragon', 'dijon']],
];
/** Pantry words that many cuisines share; on their own they only support a more telling one. */
const WEAK = new Set(['soy sauce', 'sesame oil', 'limes?', 'cumin', 'mint', 'olive oil', 'cucumbers?', 'oregano', 'cardamom', 'dijon']);

const SEASONS: [tag: string, title: RegExp, produce: RegExp][] = [
  ['Spring', any('spring(?! (onions?|rolls?|mix|water|greens))|asparagus|rhubarb|ramps?|snap peas?|fava'), any('asparagus|rhubarb|ramps|fava beans|snap peas|snow peas|fiddleheads?|morels?')],
  ['Summer', any('summer|zucchini|corn(?!bread| dog)|peach(es)?|watermelon|gazpacho|caprese|berry|berries|tomato salad|grilled'), any('zucchini|summer squash|corn on the cob|ears? (of )?(sweet )?corn|peach(es)?|nectarines?|watermelon|heirloom tomato(es)?|eggplants?|blueberries|blackberries|raspberries')],
  ['Fall', any('fall|autumn|pumpkin|butternut|apple|squash(?! blossom)|cranberr(y|ies)|thanksgiving'), any('pumpkin|butternut|acorn squash|delicata|kabocha|apples|apple cider(?! vinegar)|brussels sprouts|cranberr(y|ies)|pears')],
  ['Winter', any('winter|stew|pot roast|braised|chili(?! (crisp|oil|sauce|garlic))'), any('parsnips?|turnips?|rutabaga|celery root|blood oranges?|persimmons?')],
];

const COURSES: Rules = [
  // Anchored to the end of the title, so "Banana Bread" matches and "Shrimp in Garlic Sauce" is caught by the "in" test.
  ['Dessert', /\b(cake|cheesecake|cupcake|cookie|brownie|blondie|frosting|ice cream|sorbet|gelato|pudding|pie|tart|torte|shortcake|galette|crumble|crisp|cobbler|fudge|truffle|macaron|donut|doughnut|tiramisu|panna cotta|mousse|biscotti|bar)s?$/i],
  ['Breakfast', /\b(pancakes?|waffles?|granola|oatmeal|overnight oats|french toast|scones?|muffins?|frittatas?|omelett?es?|croissants?|breakfast\b.*)$/i],
  ['Drink', /\b(cocktail|smoothie|lemonade|margarita|sangria|spritz|latte|punch|martini|negroni|mojito|milkshake)s?$/i],
  ['Soup', /\b(soup|stew|chowder|bisque|ramen|pho|pozole|gazpacho)\b/i],
  ['Salad', /\b(salad|slaw)s?\b/i],
  ['Bread', /\b(bread|biscuit|focaccia|baguette|bagel|brioche|challah|dinner roll|flatbread|naan|pita|dough)s?$/i],
  ['Sauce', /\b(sauce|dressing|vinaigrette|dip|jam|syrup|marinade|pesto|butter|rub|seasoning)$/i],
];
// Titles the anchored course words would get wrong.
const SAVORY = /pot pie|shepherd|(fish|crab|salmon|corn|rice|potato) cakes?|tomato (tart|pie|galette)|savou?ry|pizza pie|potato (crisp|bar)s?/i;
const HAS_SIDE_DISH = /\b(with|in|over)\b/i;

const KINDS = [
  new Set(['chicken', 'turkey', 'beef', 'pork', 'lamb', 'fish', 'seafood', 'salmon', 'shellfish', 'shrimp', 'tofu', 'beans', 'eggs', 'vegetarian', 'vegan']),
  new Set([...CUISINES.map(([t]) => t.toLowerCase()), 'greek', 'asian', 'american', 'spanish']),
  new Set(['spring', 'summer', 'fall', 'autumn', 'winter']),
  new Set([...COURSES.map(([t]) => t.toLowerCase()), 'entree', 'main', 'side', 'beverage']),
];
// Compiled once: the library is read through this on every load.
const PANTRY = CUISINES.map(([tag, , words]) => ({ tag, words: words.map((w) => [w, any(w)] as const) }));

const [PROTEIN, CUISINE, SEASON, COURSE] = [0, 1, 2, 3];

function courses(title: string): string[] {
  const t = title.replace(/\s*\([^)]*\)\s*$/, '').trim();
  return COURSES.filter(([tag, words]) => {
    if (tag === 'Soup' || tag === 'Salad') return words.test(t);
    // "Carrot Cake with Frosting" is still a cake.
    const head = tag === 'Dessert' || tag === 'Breakfast' ? t.split(/ with /i)[0] : t;
    return words.test(head) && !SAVORY.test(t) && !HAS_SIDE_DISH.test(head) && !(tag === 'Sauce' && /\b(chicken|beef|pork|shrimp|salmon|tofu|pasta|noodles?)\b/i.test(t));
  }).map(([tag]) => tag).slice(0, 1);
}

function proteins(title: string, ingredients: string[], course: string[]): string[] {
  // In "shiitake, oyster and maitake mushrooms", in either order, oyster is a mushroom.
  const fungi = (x: string) => (/mushroom/i.test(x) ? x.replace(/\boysters?\b(?! sauce)/gi, ' ') : x);
  const plain = (x: string) => fungi(x).replace(NOT_ANIMAL, ' ').replace(/\b(chicken|turkey|beef|lamb) (sausages?|bacon|ham|chorizo|pepperoni|salami)\b/gi, '$1');
  const name = plain(title);
  const lines = ingredients.map(plain);
  const named = [...PROTEINS, ...TITLE_PROTEINS].filter(([, w]) => w.test(name) && !SEASONING.test(name.match(w)![0])).map(([t]) => t);
  const meat = PROTEINS.map(([t]) => t);
  const sweet = course.some((c) => c === 'Dessert' || c === 'Drink' || c === 'Bread');
  // The title wins: "Chicken Soup" with a little bacon in it is chicken.
  let found = named.some((t) => meat.includes(t)) || sweet ? named
    : [...new Set([...named, ...PROTEINS.filter(([, w]) => lines.some((l) => !SEASONING.test(l) && w.test(l))).map(([t]) => t)])];
  if (/\b(vegetarian|vegan|meatless|veggie)\b/i.test(title)) found = found.filter((t) => !meat.includes(t) || t === 'Tofu');
  found = found.slice(0, 2);
  const vegetarian = !sweet && !course.includes('Sauce') && lines.length > 2 && !ANIMAL.test(name) && !lines.some((l) => ANIMAL.test(l));
  return vegetarian ? [...found, 'Vegetarian'] : found;
}

function cuisine(title: string, ingredients: string[]): string | undefined {
  const byName = CUISINES.find(([, dish]) => dish.test(title));
  if (byName) return byName[0];
  const scores = PANTRY.map(({ tag, words }) => {
    const hits = words.filter(([, re]) => ingredients.some((l) => re.test(l)));
    const strong = hits.filter(([w]) => !WEAK.has(w)).length;
    return { tag, score: strong ? strong * 2 + (hits.length - strong) : 0 };
  }).sort((a, b) => b.score - a.score);
  // Needs a clear winner: two strong signs, or one strong and two supporting.
  return scores[0].score >= 4 && scores[0].score > scores[1].score ? scores[0].tag : undefined;
}

function season(title: string, ingredients: string[]): string | undefined {
  const named = SEASONS.find(([, words]) => words.test(title));
  if (named) return named[0];
  const scores = SEASONS.map(([tag, , produce]) => ({ tag, n: ingredients.filter((l) => produce.test(l)).length }))
    .sort((a, b) => b.n - a.n);
  return scores[0].n && scores[0].n > scores[1].n ? scores[0].tag : undefined;
}

/** Every tag the rules can produce, by kind. */
export const AUTO_TAGS: string[] = [
  ...PROTEINS.map(([t]) => t), ...TITLE_PROTEINS.map(([t]) => t), 'Vegetarian',
  ...CUISINES.map(([t]) => t), ...SEASONS.map(([t]) => t), ...COURSES.map(([t]) => t),
];

/** The household's changes to automatic tags. Keys are lower-cased; rule names are those in AUTO_TAGS. */
export interface TagRules {
  off?: string[]; // never added
  renamed?: Record<string, string>; // shown under another name
  removed?: Record<string, string[]>; // by recipe id
}

/** What a rule's tag is called in this household. */
export const tagName = (auto: string, rules: TagRules = {}): string => rules.renamed?.[auto.toLowerCase()] ?? auto;

const cache = new WeakMap<Recipe, string[][]>();

function detect(r: Recipe): string[][] {
  let found = cache.get(r);
  if (found) return found;
  const ingredients = r.ingredients.filter((i) => !i.section).map((i) => i.name);
  const course = courses(r.title);
  found = [];
  found[PROTEIN] = proteins(r.title, ingredients, course);
  found[CUISINE] = [cuisine(r.title, ingredients)].filter((x) => x !== undefined);
  found[SEASON] = [season(r.title, ingredients)].filter((x) => x !== undefined);
  found[COURSE] = course;
  cache.set(r, found);
  return found;
}

/** The automatic tags on a recipe, each with the name of the rule behind it (needed to remove it). */
export function autoMatches(r: Recipe, rules: TagRules = {}): { rule: string; tag: string }[] {
  const mine = r.tags.map((t) => t.trim().toLowerCase());
  // "Vegetarian" says what it is not, so beans, tofu and eggs can still be added beside it.
  const meatless = mine.some((t) => t === 'vegetarian' || t === 'vegan');
  const removed = rules.removed?.[r.id] ?? [];
  const shown = new Set(mine);
  return detect(r).flatMap((found, kind) => {
    let matches = found.map((t) => ({ rule: t.toLowerCase(), tag: tagName(t, rules) }));
    if (meatless && kind === PROTEIN) matches = matches.filter((m) => ['tofu', 'beans', 'eggs'].includes(m.rule));
    const suggested = new Set(matches.map((m) => m.tag.toLowerCase()));
    const replaced = mine.some((t) => KINDS[kind].has(t) && !suggested.has(t) &&
      !(kind === PROTEIN && (t === 'vegetarian' || t === 'vegan')));
    return replaced ? [] : matches.filter((m) => {
      const name = m.tag.toLowerCase();
      if (rules.off?.includes(m.rule) || removed.includes(m.rule) || shown.has(name)) return false;
      shown.add(name);
      return true;
    });
  });
}

export const autoTags = (r: Recipe, rules?: TagRules): string[] => autoMatches(r, rules).map((m) => m.tag);

/** Hand-set tags first, then the automatic ones. Use this to show and filter; save only recipe.tags. */
export const allTags = (r: Recipe, rules?: TagRules): string[] => [...r.tags, ...autoTags(r, rules)];
