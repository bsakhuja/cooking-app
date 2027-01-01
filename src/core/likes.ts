/**
 * What people like, as a few words each ("tacos", "salmon"). A nudge for picking dinners among those eating that
 * night; avoid words always win. A text match against title, tags and ingredients, like avoid words.
 */
import { isIn, roster } from './eaters.js';
import { guestsAt } from './guests.js';
import { singular } from './grocery.js';
import type { Settings, Week } from './planner.js';
import { allTags } from './tags.js';
import type { Recipe } from './types.js';

export interface Liker { name: string; likes?: string[] }
export interface Liked { name: string; word: string }

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Each person who likes something in the recipe, with the first of their words that matches. */
export function likedBy(recipe: Recipe, people: Liker[], settings: Settings): Liked[] {
  if (!people.some((p) => p.likes?.length)) return [];
  const all = `${recipe.title} ${allTags(recipe, settings.tagRules).join(' ')} ${recipe.ingredients.map((i) => i.name).join(' ')}`.toLowerCase();
  return people.flatMap((p) => {
    const word = p.likes?.find((w) => {
      const plain = w.trim().toLowerCase();
      // "tacos" finds "taco" and the other way round, but "pea" does not find "peanut".
      return !!plain && new RegExp(`\\b${escape(plain.replace(/\S+$/, singular))}(s|es)?\\b`).test(all);
    });
    return word ? [{ name: p.name, word: word.trim() }] : [];
  });
}

/** The household members and saved guests eating on a night. */
export const eatingOn = (date: string, week: Week, settings: Settings): Liker[] =>
  [...roster(settings).filter((e) => isIn(e, date, week)), ...guestsAt(week.guestNights?.[date], settings)];

/** "Sam likes tacos", or "Sam and Ana like this". */
export function likeNote(liked: Liked[]): string {
  if (!liked.length) return '';
  if (liked.length === 1) return `${liked[0].name} likes ${liked[0].word}`;
  const names = liked.map((l) => l.name);
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)} like this`;
}
