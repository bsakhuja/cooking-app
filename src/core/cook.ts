/** Pure helpers for cook mode: ingredient scaling and timers found in step text. */
import { SECTION } from './types.js';

const FRACTIONS: Record<string, number> = { '½': 0.5, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 0.25, '¾': 0.75, '⅛': 0.125 };
const NUM = String.raw`(?:\d+\s+\d+/\d+|\d+/\d+|\d+(?:\.\d+)?(?:\s*[½⅓⅔¼¾⅛])?|[½⅓⅔¼¾⅛])`;
export const LEADING = new RegExp(`^\\s*(${NUM})(?:(\\s*(?:-|–|to)\\s*)(${NUM}))?`);

export function toNumber(s: string): number {
  return s
    .replace(/[½⅓⅔¼¾⅛]/g, (c) => ` ${FRACTIONS[c]}`)
    .trim()
    .split(/\s+/)
    .reduce((sum, part) => {
      const [a, b] = part.split('/');
      return sum + (b ? Number(a) / Number(b) : Number(a));
    }, 0);
}

export function formatAmount(n: number): string {
  const whole = Math.floor(n);
  const rest = n - whole;
  if (rest < 0.02) return String(whole);
  if (rest > 0.98) return String(whole + 1);
  const match = Object.entries(FRACTIONS).find(([, v]) => Math.abs(v - rest) < 0.02);
  if (match) return whole ? `${whole} ${match[0]}` : match[0];
  return String(Math.round(n * 100) / 100);
}

/** Scales the leading amount (or range) of a free-text quantity; anything else is left as written. */
export function scaleQuantity(q: string | undefined, factor: number): string | undefined {
  if (!q || factor === 1) return q;
  return q.replace(LEADING, (_m, a: string, sep?: string, b?: string) =>
    formatAmount(toNumber(a) * factor) + (b ? sep + formatAmount(toNumber(b) * factor) : ''),
  );
}

export interface StepTimer { label: string; seconds: number }

/** "simmer 20 to 25 minutes" gives a 20 minute timer (the earlier check-in time). */
export function findTimers(step: string): StepTimer[] {
  const re = /(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*\d+(?:\.\d+)?)?[\s-]*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b/gi;
  return [...step.matchAll(re)].map((m) => {
    const unit = m[2].toLowerCase();
    const mult = unit.startsWith('h') ? 3600 : unit.startsWith('m') ? 60 : 1;
    return { label: m[0], seconds: Math.round(Number(m[1]) * mult) };
  });
}

/** 90 reads "1 min 30 sec". */
export function formatDuration(seconds: number): string {
  const parts = [[Math.floor(seconds / 3600), 'hr'], [Math.floor(seconds / 60) % 60, 'min'], [seconds % 60, 'sec']] as const;
  return parts.filter(([n]) => n).map(([n, unit]) => `${n} ${unit}`).join(' ');
}

/** Splits steps into real steps, each tagged with the section heading above it. */
export function cookSteps(steps: string[]): { text: string; section?: string }[] {
  let section: string | undefined;
  return steps.flatMap((s) => {
    if (!s.startsWith(SECTION)) return [{ text: s, section }];
    section = s.slice(SECTION.length);
    return [];
  });
}

/** Steps grouped under their headings. `first` is how many steps come before the group, so numbering carries on. */
export function stepGroups(steps: string[]): { section?: string; first: number; texts: string[] }[] {
  const groups: { section?: string; first: number; texts: string[] }[] = [];
  cookSteps(steps).forEach(({ text, section }, n) => {
    const last = groups.at(-1);
    if (last && last.section === section) last.texts.push(text);
    else groups.push({ section, first: n, texts: [text] });
  });
  return groups;
}

// A full stop, then a capital. "12 oz. tofu" carries on in lower case, and "e.g. Parmesan" is excused.
const STOP = /(?<!\be\.g)(?<!\bi\.e)(?<!\bSt)[.!?]["”’)]?\s+(?=["“(]?\p{Lu})/gu;

export interface Span { start: number; end: number }

/** A step's sentences, as spans of its text, so cook mode can show one to a line. The iOS app splits the same way. */
export function cookLines(step: string): Span[] {
  const lines: Span[] = [];
  let depth = 0, counted = 0, start = 0;
  const add = (to: number) => {
    const length = step.slice(start, to).trimEnd().length;
    if (length > 0) lines.push({ start, end: start + length });
    start = to;
  };
  for (const match of step.matchAll(STOP)) {
    // Never split inside brackets.
    for (const c of step.slice(counted, match.index)) {
      if (c === '(') depth++;
      else if (c === ')') depth = Math.max(0, depth - 1);
    }
    counted = match.index;
    if (depth === 0 || match[0].includes(')')) add(match.index + match[0].length);
  }
  add(step.length);
  return lines;
}
