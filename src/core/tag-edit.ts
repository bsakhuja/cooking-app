/** Library-wide tag changes. Each returns what to save; nothing is changed in place. */
import { allTags, AUTO_TAGS, tagName, type TagRules } from './tags.js';
import type { Recipe } from './types.js';

export interface TagChange {
  recipes: { id: string; tags: string[] }[]; // only those whose hand-set tags change
  rules: TagRules;
}

const low = (s: string) => s.trim().toLowerCase();
const unique = (tags: string[]) => tags.filter((t, i) => tags.findIndex((x) => low(x) === low(t)) === i);

/** How many recipes show each tag, hand-set or automatic, whatever the capitals. */
export function tagCounts(recipes: Recipe[], rules: TagRules = {}): { tag: string; count: number }[] {
  const found = new Map<string, { tag: string; count: number }>();
  // Hand-set tags first, so their spelling is the one shown.
  for (const t of recipes.flatMap((r) => r.tags)) if (!found.has(low(t))) found.set(low(t), { tag: t, count: 0 });
  for (const r of recipes)
    for (const t of unique(allTags(r, rules))) {
      const entry = found.get(low(t));
      if (entry) entry.count++;
      else found.set(low(t), { tag: t, count: 1 });
    }
  return [...found.values()].sort((a, b) => a.tag.localeCompare(b.tag));
}

/** The rules whose tag currently goes by this name. */
const rulesNamed = (tag: string, rules: TagRules) => AUTO_TAGS.filter((a) => low(tagName(a, rules)) === low(tag)).map(low);

/** Renaming onto an existing tag merges the two. */
export function renameTag(recipes: Recipe[], rules: TagRules, from: string, to: string): TagChange {
  const existing = low(from) === low(to) ? undefined : tagCounts(recipes, rules).find((x) => low(x.tag) === low(to))?.tag;
  const name = existing ?? to.trim();
  const renamed = { ...rules.renamed };
  for (const rule of rulesNamed(from, rules)) renamed[rule] = name;
  return {
    recipes: recipes
      .filter((r) => r.tags.some((t) => low(t) === low(from)))
      .map((r) => ({ id: r.id, tags: unique(r.tags.map((t) => (low(t) === low(from) ? name : t))) })),
    rules: { ...rules, renamed },
  };
}

/** Takes the tag off every recipe and stops it being added automatically. */
export function deleteTag(recipes: Recipe[], rules: TagRules, tag: string): TagChange {
  return {
    recipes: recipes
      .filter((r) => r.tags.some((t) => low(t) === low(tag)))
      .map((r) => ({ id: r.id, tags: r.tags.filter((t) => low(t) !== low(tag)) })),
    rules: { ...rules, off: [...new Set([...(rules.off ?? []), ...rulesNamed(tag, rules)])] },
  };
}

export function setAuto(rules: TagRules, auto: string, on: boolean): TagRules {
  const off = (rules.off ?? []).filter((x) => x !== low(auto));
  return { ...rules, off: on ? off : [...off, low(auto)] };
}

export function removeAuto(rules: TagRules, id: string, rule: string): TagRules {
  return { ...rules, removed: { ...rules.removed, [id]: [...new Set([...(rules.removed?.[id] ?? []), rule])] } };
}

export function restoreAuto(rules: TagRules, id: string): TagRules {
  const { [id]: _gone, ...removed } = rules.removed ?? {};
  return { ...rules, removed };
}
