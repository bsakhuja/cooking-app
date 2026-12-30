/**
 * Grams in one US cup, for showing cup and spoon amounts by weight.
 * Source: King Arthur Baking's Ingredient Weight Chart, read 2026-12-29:
 * https://www.kingarthurbaking.com/learn/ingredient-weight-chart
 * (spoon figures are scaled to a cup: 16 tbsp or 48 tsp). Water is not on the chart; 1 ml weighs 1 g.
 * A line must name exactly one of these. Anything else has no figure and keeps its written amount.
 */
const CUP: [string, number][] = [
  ['(all-purpose |bread |cake )?flour', 120],
  ['almond flour', 96],
  ['cornstarch', 112],
  ['((old-fashioned|quick-cooking|quick|rolled) )*oats', 89],
  ['(granulated |white |granulated white )?sugar', 198],
  ['(light |dark )?brown sugar', 213],
  ["(confectioners'? |powdered |icing )sugar", 113],
  ['(cocoa|cocoa powder)', 84],
  ['((semisweet|semi-sweet|bittersweet|dark|milk) )?chocolate chips', 170],
  ['butter', 226],
  ['(vegetable )?shortening', 184],
  ['(vegetable|canola|canola or safflower) oil', 198],
  ['olive oil', 200],
  ['water', 236.6],
  ['((whole|low-fat|skim) )?milk', 227],
  ['buttermilk', 227],
  ['((heavy|whipping|heavy whipping|light) )?cream', 227],
  ['half-and-half', 227],
  ['sour cream', 227],
  ['cream cheese', 227],
  ['(ricotta|ricotta cheese|mascarpone|mascarpone cheese)', 227],
  ['((full-fat|light) )?coconut milk', 241],
  ['(parmesan|parmesan cheese)', 100],
  ['(feta|feta cheese)', 114],
  ['(cheddar|mozzarella|monterey jack|swiss)( cheese)?', 113],
  ['peanut butter', 270],
  ['tahini', 256],
  ['maple syrup', 312],
  ['molasses', 340],
  ['corn syrup', 312],
  ['honey', 336],
  ['table salt', 288],
  ['diamond crystal( kosher)? salt', 128],
  ["morton('s)?( kosher)? salt", 256],
  ['baking soda', 288],
  ['baking powder', 192],
  ['vanilla( extract)?', 224],
  ['lemon juice', 224],
  ['tomato paste', 232],
  ['mayonnaise', 226],
  ['unsweetened( shredded)? coconut|shredded unsweetened coconut', 53],
  ['sweetened( shredded)? coconut|shredded sweetened coconut', 85],
  ['raisins', 149],
  ['dried cranberries', 114],
  ['walnuts', 113],
  ['pecans', 105],
  ['almonds', 142],
  ['pistachios', 120],
  ['cashews', 113],
  ['peanuts', 142],
  ['sesame seeds', 142],
  ['chia seeds', 148],
  ['pumpkin seeds', 160],
  ['panko', 50],
  ['dried breadcrumbs', 112],
  ['(long-grain |long-grain white |white )rice', 198],
  ['quinoa', 177],
];

// Vegetables only count in the cut the chart weighed.
const CUT: [string, RegExp, number][] = [
  ['((yellow|white|red) )?onions?', /\b(chopped|diced)\b/i, 142],
  ['garlic', /\bminced\b/i, 224],
  ['carrots?', /\bgrated\b/i, 99],
  ['celery', /\b(chopped|diced)\b/i, 142],
  ['mushrooms?', /\bsliced\b/i, 78],
  ['(red |green |yellow )?bell peppers?', /\b(chopped|diced)\b/i, 142],
  ['(scallions?|green onions?)', /\bsliced\b/i, 64],
  ['bananas?', /\bmashed\b/i, 227],
  ['pumpkin', /\bpur[eé]e\b/i, 227],
];

// Words that do not change what is being weighed.
const FILLER = new RegExp(
  String.raw`(?<![\w-])(fresh|freshly|large|medium|small|finely|coarsely|roughly|thinly|chopped|grated|sliced|diced|minced|mashed|pur[eé]ed?|shelled|` +
  String.raw`peeled|packed|sifted|melted|softened|cold|warm|hot|unsalted|salted|pure|organic|raw|toasted|shredded(?! (un)?sweetened)|optional|plump|golden)(?![\w-])`,
  'g',
);

const clean = (text: string) => text
  .replace(/\([^)]*\)?/g, ' ')
  .replace(/\b(plus more|plus extra|for (serving|garnish|greasing|dusting|drizzling|the \w+)|to taste|as needed|divided|at room temperature)\b/g, ' ')
  .replace(FILLER, ' ')
  .replace(/[^a-z'é -]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const exactly = (pattern: string) => new RegExp(`^(?:${pattern})$`);

export function gramsPerCup(name: string): number | undefined {
  const raw = name.toLowerCase().replace(/’/g, "'");
  // "shredded coconut, sweetened or unsweetened" and "1 cup sugar or honey" could be either.
  if (/\bor\b/.test(raw.replace(/\([^)]*\)?/g, ' ').replace('canola or safflower', ''))) return undefined;
  // The name is what comes before the first comma that leaves something; the rest is preparation.
  const [head = '', ...rest] = raw.replace(/\([^)]*\)?/g, ' ').split(',').map(clean).filter(Boolean);
  if (/\b(cooked|frozen|canned|whole)\b/.test(rest.join(' ')) && !/milk/.test(head)) return undefined;
  const plain = CUP.find(([p]) => exactly(p).test(head));
  if (plain) return plain[1];
  return CUT.find(([p, cut]) => exactly(p).test(head) && cut.test(raw))?.[2];
}
