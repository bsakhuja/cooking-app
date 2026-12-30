/**
 * US and metric conversion for display. Recipes are stored as written.
 * In "metric" and "us", volumes stay volumes and weights stay weights, and spoons are left alone.
 * In "grams" and "ounces", cups and spoons are also shown by weight, marked "≈", using the
 * figures in density.ts. An ingredient without a figure keeps its written amount.
 */
import { formatAmount, scaleQuantity, toNumber } from './cook.js';
import { gramsPerCup } from './density.js';

export type Units = 'written' | 'us' | 'metric' | 'grams' | 'ounces';
type System = 'us' | 'metric';
const systemOf = (units: Exclude<Units, 'written'>): System => (units === 'us' || units === 'ounces' ? 'us' : 'metric');
export const byWeight = (units: Units) => units === 'grams' || units === 'ounces';

const NUM = String.raw`(?:\d+\s+\d+/\d+|\d+/\d+|\d+(?:\.\d+)?(?:\s*[½⅓⅔¼¾⅛])?|[½⅓⅔¼¾⅛])`;
const RANGE = String.raw`\s*(?:-|–|to)\s*`;

// [pattern, system, kind, size in ml or grams]
const UNITS: [string, System, 'volume' | 'weight', number][] = [
  [String.raw`fl\.? ?oz|fluid ounces?`, 'us', 'volume', 29.574],
  ['cups?', 'us', 'volume', 236.59],
  ['pints?', 'us', 'volume', 473.18],
  ['quarts?|qts?', 'us', 'volume', 946.35],
  ['gallons?', 'us', 'volume', 3785.4],
  ['ounces?|oz', 'us', 'weight', 28.35],
  ['pounds?|lbs?', 'us', 'weight', 453.59],
  ['milliliters?|millilitres?|ml', 'metric', 'volume', 1],
  ['liters?|litres?|l', 'metric', 'volume', 1000],
  ['kilograms?|kg', 'metric', 'weight', 1000],
  ['grams?|g', 'metric', 'weight', 1],
];
const ANY_UNIT = UNITS.map((u) => u[0]).join('|');
const unitNames = (system: System) => UNITS.filter((u) => u[1] === system).map((u) => u[0]).join('|');

// A trailing dot belongs to the abbreviation only when the sentence carries on ("12 oz. tofu").
const MEASURE = new RegExp(
  String.raw`(?<![\w/.])(${NUM})(?:${RANGE}(${NUM}))?\s*(${ANY_UNIT})(?![\w-])(\.(?=\s+[a-z(]|,))?`,
  'gi',
);
const TEMPERATURE = new RegExp(
  String.raw`(?<![\w/.])(\d{2,3})(?:${RANGE}(\d{2,3}))?(?:\s*(?:°|º|degrees?\b)(?:\s*(F|C|Fahrenheit|Celsius)\b)?|(F|C)\b)`,
  'g',
);

const round = (n: number, step: number) => Math.round(n / step) * step;
const trim = (n: number) => String(Math.round(n * 100) / 100);
/** Nearest quarter or third, so cups read the way measuring cups are marked. */
const cupRound = (n: number) => (Math.abs(round(n, 1 / 3) - n) < Math.abs(round(n, 0.25) - n) ? round(n, 1 / 3) : round(n, 0.25));

function toMetric(sizes: number[], kind: 'volume' | 'weight'): string {
  const [small, big] = kind === 'volume' ? ['ml', 'l'] : ['g', 'kg'];
  const large = Math.max(...sizes) >= 1000;
  const show = (n: number) => (large ? trim(round(n / 1000, 0.05)) : trim(round(n, n < 10 ? 1 : n < 200 ? 5 : 10)));
  return `${sizes.map(show).join('–')} ${large ? big : small}`;
}

function toUs(sizes: number[], kind: 'volume' | 'weight'): string {
  const max = Math.max(...sizes);
  if (kind === 'weight') {
    const oz = max / 28.35;
    if (oz >= 16) return `${sizes.map((g) => formatAmount(round(g / 453.59, 0.25))).join('–')} lb`;
    return `${sizes.map((g) => formatAmount(round(g / 28.35, oz < 4 ? 0.25 : 0.5) || 0.25)).join('–')} oz`;
  }
  if (max < 14) return `${sizes.map((ml) => formatAmount(round(ml / 4.929, 0.25) || 0.25)).join('–')} tsp`;
  if (max < 58) return `${sizes.map((ml) => formatAmount(round(ml / 14.787, 0.5))).join('–')} tbsp`;
  const cups = sizes.map((ml) => cupRound(ml / 236.59));
  return `${cups.map(formatAmount).join('–')} ${Math.max(...cups) > 1 ? 'cups' : 'cup'}`;
}

function convertMeasures(text: string, to: System, weightsOnly: boolean): string {
  // "1 cup (130 g)" or "½ cup/45 grams" already says it in the wanted system.
  const given = new RegExp(String.raw`^\s*(?:\([^)]*?|/\s*)\d+\s*[½⅓⅔¼¾⅛]?\s*(?:${unitNames(to)})(?![\w-])`, 'i');
  return text.replace(MEASURE, (match: string, a: string, b: string | undefined, name: string, _dot: unknown, at: number) => {
    const unit = UNITS.find((u) => new RegExp(`^(?:${u[0]})$`, 'i').test(name));
    if (!unit || unit[1] === to || (weightsOnly && unit[2] !== 'weight') || given.test(text.slice(at + match.length))) return match;
    const sizes = (b ? [a, b] : [a]).map((n) => toNumber(n) * unit[3]);
    return (to === 'metric' ? toMetric : toUs)(sizes, unit[2]);
  });
}

/**
 * A bare "degrees" under 250 could be either scale. It is read as Fahrenheit only when the recipe
 * otherwise uses US measures.
 */
function convertTemperatures(text: string, to: System, usRecipe: boolean): string {
  return text.replace(TEMPERATURE, (match: string, a: string, b: string | undefined, long: string | undefined, short: string | undefined, at: number) => {
    const scale = (long ?? short)?.[0].toUpperCase() ?? (Number(a) >= 250 || usRecipe ? 'F' : undefined);
    if (!scale || scale === (to === 'metric' ? 'C' : 'F')) return match;
    if (/\b(rotat|turn|spin)\w*\s+(it\s+|the \w+\s+)?$/i.test(text.slice(0, at))) return match;
    const other = to === 'metric' ? 'C' : 'F';
    // "350°F (175°C)" already has both.
    if (new RegExp(String.raw`^\s*(?:\(|/)\s*\d{2,3}\s*(?:°|º|degrees?)?\s*${other}\b`).test(text.slice(at + match.length))) return match;
    const convert = (n: string) => round(scale === 'F' ? ((Number(n) - 32) * 5) / 9 : (Number(n) * 9) / 5 + 32, 5);
    return `${[a, b].filter((n): n is string => !!n).map(convert).join('–')}°${other}`;
  });
}

export const usesUsUnits = (texts: (string | undefined)[]) =>
  texts.some((t) => t && /\d\s*[½⅓⅔¼¾⅛]?\s*(cups?|oz|ounces?|lbs?|pounds?)\b|[½⅓⅔¼¾⅛]\s*cup/i.test(t));

export function convertText(text: string, units: Units, usRecipe = true): string {
  if (units === 'written') return text;
  const to = systemOf(units);
  return convertTemperatures(convertMeasures(text, to, byWeight(units)), to, usRecipe);
}

// A whole amount that is a volume and nothing else: "1 ½ cups", "2-3 tbsp".
const VOLUME = new RegExp(String.raw`^\s*(${NUM})(?:${RANGE}(${NUM}))?\s*(cups?|tablespoons?|tbsps?|tbs|teaspoons?|tsps?|milliliters?|millilitres?|ml)\.?\s*$`, 'i');
const inCups = (unit: string) => (/^c/i.test(unit) ? 1 : /^(tb|table)/i.test(unit) ? 1 / 16 : /^t/i.test(unit) ? 1 / 48 : 1 / 236.59);

function showWeight(grams: number[], units: Units): string | undefined {
  if (units === 'grams') {
    return `${grams.map((g) => trim(g < 50 ? Math.max(1, Math.round(g)) : round(g, 5))).join('–')} g`;
  }
  // Under a quarter ounce a kitchen scale in ounces cannot show it, so the spoon is more use.
  return Math.min(...grams) < 7 ? undefined : toUs(grams, 'weight');
}

/** A cup or spoon amount by weight; undefined when there is no figure for the ingredient. */
function weigh(quantity: string, name: string, factor: number, units: Units): string | undefined {
  const volume = quantity.match(VOLUME);
  if (!volume) return undefined;
  const [, a, b, unit] = volume;
  // The recipe's own weight beats the chart: "1 cup" of "brown sugar (packed; 200 g)".
  const own = /^cup/i.test(unit) && name.match(/\([^)]*?\b(\d+(?:\.\d+)?)\s*(?:g|grams?)\b[^)]*\)/i);
  if (own) {
    const grams = Number(own[1]) * factor;
    return units === 'ounces' ? showWeight([grams], units) : `${trim(grams)} g`;
  }
  const perCup = gramsPerCup(name);
  if (!perCup) return undefined;
  const shown = showWeight((b ? [a, b] : [a]).map((n) => toNumber(n) * inCups(unit) * perCup), units);
  return shown && `≈ ${shown}`;
}

/** An ingredient's amount, scaled and then converted. */
export function displayQuantity(quantity: string | undefined, name: string, factor: number, units: Units): string | undefined {
  const scaled = scaleQuantity(quantity, factor);
  if (!scaled || units === 'written') return scaled;
  if (byWeight(units)) return weigh(scaled, name, factor, units) ?? convertText(scaled, units);
  // Prefer the recipe's own weight here too.
  if (units === 'metric' && /\bcups?\b/i.test(scaled)) {
    const own = name.match(/\([^)]*?\b(\d+(?:\.\d+)?)\s*(g|grams?)\b[^)]*\)/i);
    if (own) return scaleQuantity(`${own[1]} g`, factor);
  }
  return convertText(scaled, units);
}
