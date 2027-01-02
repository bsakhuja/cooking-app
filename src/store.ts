import { useCallback, useEffect, useRef, useState } from 'react';
import { AUTO_NOTE, dueCooks, handledThrough, historyEdit } from './core/autolog';
import { nobodyEating } from './core/eaters';
import { reportError } from './errors';
import { parseCrouton, type ImportResult } from './core/crouton';
import { keptNote } from './core/home';
import { approve, DEFAULT_SETTINGS, editDraft, EMPTY_WEEK, withLeftover, weekStart, type DraftSlot, type Settings, type Week } from './core/planner';
import type { TagRules } from './core/tags';
import { SAMPLE_LOG, SAMPLE_PLAN, SAMPLE_RECIPES } from './core/sample';
import type { CookLogEntry, PlanSlot, Recipe } from './core/types';
import { STARTER_RECIPES } from './core/starter-recipes';
import { idbGet, idbPut } from './data/idb';
import { localPhotos } from './data/photos';
import type { Remote } from './data/supabase';

interface State {
  recipes: Recipe[]; log: CookLogEntry[]; plan: PlanSlot[]; people: string[];
  settings: Settings; weeks: Record<string, Week>; // weeks are keyed by their Monday
}
const blank = { recipes: [], log: [], plan: [], settings: DEFAULT_SETTINGS, weeks: {} };
const sample: State = { recipes: SAMPLE_RECIPES, log: SAMPLE_LOG, plan: SAMPLE_PLAN, people: ['Person A', 'Person B'], settings: DEFAULT_SETTINGS, weeks: {} };

export const today = () => new Date().toLocaleDateString('en-CA'); // local YYYY-MM-DD, not UTC

/** Without a remote, data lives in localStorage. With one, changes apply on screen first and then save. */
export function useStore(remote?: Remote, people?: string[]) {
  const [s, setS] = useState<State>(() => (remote ? { ...blank, people: people ?? [] } : sample));
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = remote ? remote.load() : idbGet<State>('state', 'v1');
    load
      .then((data) => { setS((p) => ({ ...p, ...data })); setLoading(false); })
      // On failure stay in the loading state for writes, so sample data never overwrites a saved library.
      .catch((e: Error) => setError(`Could not load: ${e.message}`));
  }, [remote]);

  useEffect(() => {
    if (remote || loading) return;
    idbPut('state', 'v1', s).catch(() => setError('Browser storage failed; changes will not be kept.'));
  }, [s, remote, loading]);

  useEffect(() => { if (error) reportError(new Error(error)); }, [error]);

  // Once per visit, after loading: dinners whose day has passed go into the cooking history.
  const swept = useRef(false);
  useEffect(() => {
    if (loading || swept.current) return;
    swept.current = true;
    if (s.settings.autoLog === false) return;
    const out = Object.values(s.weeks).flatMap((w) => w.dinnersOut);
    const empty = s.plan.map((x) => x.date).filter((d) => nobodyEating(d, s.weeks[weekStart(d)] ?? EMPTY_WEEK, s.settings));
    const due = dueCooks(s.plan, s.log, s.settings, [...out, ...empty], today()).map((d) => ({ ...d, ratings: {}, notes: AUTO_NOTE }));
    const through = handledThrough(s.settings, today());
    if (!due.length && through === s.settings.autoLoggedThrough) return;
    (async () => {
      const added = remote ? await remote.addAutoLog(due) : due.map((d) => ({ ...d, id: crypto.randomUUID() }));
      const settings = { ...s.settings, autoLoggedThrough: through };
      setS((p) => ({ ...p, log: [...p.log, ...added], settings: { ...p.settings, autoLoggedThrough: through } }));
      // Saved after the entries, so a failure is retried on the next visit.
      await remote?.saveSettings(settings);
    })().catch((e: Error) => setError(`Could not update cooking history: ${e.message}`));
  }, [loading, s, remote]);

  const setPeople = useCallback((people: string[]) => setS((p) => ({ ...p, people })), []);
  const save = (op?: Promise<void>) => op?.catch((e: Error) => setError(`Not saved, reload and retry: ${e.message}`));

  return {
    ...s,
    error,
    loading,
    setPeople,
    local: !remote,
    async importCrouton(json: unknown): Promise<ImportResult> {
      const res = parseCrouton(json, s.recipes);
      await remote?.addRecipes([...res.recipes, ...res.updates]);
      const changed = new Map(res.updates.map((r) => [r.id, r]));
      setS((p) => ({ ...p, recipes: [...p.recipes.map((r) => changed.get(r.id) ?? r), ...res.recipes] }));
      return res;
    },
    /** Saved before it shows, so a failure leaves the form open to retry. */
    async addRecipe(recipe: Recipe) {
      await remote?.addRecipes([recipe]);
      // The database stamps its own time; this one keeps "Newest added" right until the next load.
      setS((p) => ({ ...p, recipes: [...p.recipes, { ...recipe, createdAt: new Date().toISOString() }] }));
    },
    /** The starter dinners this library does not have yet; ones already there, edited or not, are left alone. */
    async addStarters() {
      const have = new Set(s.recipes.map((r) => r.id));
      const added = STARTER_RECIPES.filter((r) => !have.has(r.id));
      await remote?.addRecipes(added);
      const createdAt = new Date().toISOString();
      setS((p) => ({ ...p, recipes: [...p.recipes, ...added.map((r) => ({ ...r, createdAt }))] }));
    },
    /** For good, with its photos, history and planned nights. */
    async deleteRecipe(recipe: Recipe) {
      await remote?.deleteRecipe(recipe);
      const drafted = Object.entries(s.weeks).filter(([, w]) => w.draft?.some((d) => d.recipeId === recipe.id))
        .map(([start, w]) => [start, { ...w, draft: w.draft!.filter((d) => d.recipeId !== recipe.id) }] as const);
      setS((p) => ({
        ...p,
        recipes: p.recipes.filter((r) => r.id !== recipe.id),
        log: p.log.filter((e) => e.recipeId !== recipe.id),
        plan: p.plan.filter((x) => x.recipeId !== recipe.id),
        weeks: { ...p.weeks, ...Object.fromEntries(drafted) },
      }));
      // A draft that still named it could not be approved.
      for (const [start, week] of drafted) save(remote?.saveWeek(start, week));
    },
    async updateRecipe(recipe: Recipe) {
      await remote?.updateRecipe(recipe);
      setS((p) => ({ ...p, recipes: p.recipes.map((r) => (r.id === recipe.id ? { ...recipe, rating: r.rating, favorite: r.favorite, markedCooked: r.markedCooked, photoCount: r.photoCount, createdAt: r.createdAt } : r)) }));
    },
    clearSamples: () => {
      const ids = new Set(SAMPLE_RECIPES.map((r) => r.id));
      setS((p) => ({
        ...p,
        recipes: p.recipes.filter((r) => !ids.has(r.id)),
        log: p.log.filter((e) => !ids.has(e.recipeId)),
        plan: p.plan.filter((x) => !ids.has(x.recipeId)),
      }));
    },
    logCook(recipeId: string, ratings: Record<string, number>, date = today()) {
      const entry: CookLogEntry = { id: crypto.randomUUID(), recipeId, date, ratings };
      // Rating a dinner the meal plan already logged replaces that entry instead of counting it twice.
      const auto = s.log.find((e) => e.recipeId === recipeId && e.date === date && e.notes === AUTO_NOTE);
      setS((p) => ({ ...p, log: [...p.log.filter((e) => e.id !== auto?.id), entry] }));
      save(remote?.addLog(entry).then(() => auto && remote.removeLog(auto.id)));
    },
    /** Puts ratings on a cook already in the history, by replacing its entry. */
    rateCook(old: CookLogEntry, ratings: Record<string, number>, date: string) {
      const entry: CookLogEntry = { id: crypto.randomUUID(), recipeId: old.recipeId, date, ratings, notes: keptNote(old), wouldRepeat: old.wouldRepeat };
      setS((p) => ({ ...p, log: [...p.log.filter((e) => e.id !== old.id), entry] }));
      // The old entry goes only after the new one is saved.
      save(remote?.addLog(entry).then(() => remote.removeLog(old.id)));
    },
    removeLog(id: string) {
      setS((p) => ({ ...p, log: p.log.filter((e) => e.id !== id) }));
      save(remote?.removeLog(id));
    },
    rate(id: string, rating: number) {
      setS((p) => ({ ...p, recipes: p.recipes.map((r) => (r.id === id ? { ...r, rating } : r)) }));
      save(remote?.rate(id, rating));
    },
    setFavorite(id: string, favorite: boolean) {
      setS((p) => ({ ...p, recipes: p.recipes.map((r) => (r.id === id ? { ...r, favorite } : r)) }));
      save(remote?.setFavorite(id, favorite));
    },
    markCooked(id: string, cooked: boolean) {
      setS((p) => ({ ...p, recipes: p.recipes.map((r) => (r.id === id ? { ...r, markedCooked: cooked } : r)) }));
      save(remote?.markCooked(id, cooked));
    },
    photos: remote?.photos ?? localPhotos,
    /** Records photos already written to the photo store. Call in batches: each call saves the library. */
    async addPhotoCounts(counts: Map<string, number>) {
      await Promise.all([...counts].map(([id, n]) => remote?.setPhotoCount(id, n)));
      setS((p) => ({ ...p, recipes: p.recipes.map((r) => (counts.has(r.id) ? { ...r, photoCount: counts.get(r.id) } : r)) }));
    },
    /** Hand-set tags on some recipes, and optionally the automatic tag rules. Recipes are saved first. */
    async changeTags({ recipes, rules }: { recipes: { id: string; tags: string[] }[]; rules?: TagRules }) {
      const next = new Map(recipes.map((r) => [r.id, r.tags]));
      const settings = rules && { ...s.settings, tagRules: rules };
      setS((p) => ({ ...p, settings: settings ?? p.settings, recipes: p.recipes.map((r) => (next.has(r.id) ? { ...r, tags: next.get(r.id)! } : r)) }));
      await save(remote?.setTags(recipes).then(async () => { if (settings) await remote.saveSettings(settings); }));
    },
    saveSettings(settings: Settings) {
      setS((p) => ({ ...p, settings }));
      save(remote?.saveSettings(settings));
    },
    saveWeek(start: string, week: Week) {
      setS((p) => ({ ...p, weeks: { ...p.weeks, [start]: week } }));
      save(remote?.saveWeek(start, week));
    },
    approveWeek(start: string) {
      const week = s.weeks[start];
      if (!week?.draft) return;
      const { next, added, removed } = approve(start, week.draft, s.plan, s.log);
      const done = { ...week, draft: null };
      setS((p) => ({ ...p, plan: next, weeks: { ...p.weeks, [start]: done } }));
      // The draft is cleared only after the plan is saved, so a failure leaves it there to approve again.
      save(remote?.replaceSlots(added, removed).then(() => remote.saveWeek(start, done, true)));
    },
    /**
     * Changes one dinner on a day, in the week's draft if it has one and otherwise in the plan itself.
     * Give `from` and `to` to replace, only `to` to add, only `from` to remove.
     */
    editDinner(date: string, from?: string, to?: DraftSlot) {
      if (from === to?.recipeId) return;
      const start = weekStart(date);
      const week = s.weeks[start] ?? EMPTY_WEEK;
      // A night with something to cook is no longer a night out.
      const home = to ? week.dinnersOut.filter((d) => d !== date) : week.dinnersOut;
      // Cooking on a day also replaces any leftovers chosen for it.
      const hadLeftovers = !!to && !!week.leftovers?.[date];
      const base = hadLeftovers ? withLeftover(week, date) : week;
      const next = { ...base, dinnersOut: home, draft: week.draft && editDraft(week.draft, date, from, to) };
      const weekChanged = !!week.draft || hadLeftovers || home.length !== week.dinnersOut.length;
      if (weekChanged) {
        setS((p) => ({ ...p, weeks: { ...p.weeks, [start]: next } }));
        save(remote?.saveWeek(start, next));
      }
      if (week.draft) return;

      const added: PlanSlot[] = to ? [{ date, meal: 'dinner', recipeId: to.recipeId }] : [];
      const removed = s.plan.filter((x) => x.date === date && x.meal === 'dinner' && x.recipeId === from);
      const { drop, add } = historyEdit(date, from, to?.recipeId, s.log, s.settings, today());
      const gone = new Set(drop.map((e) => e.id));
      const due = add && { ...add, ratings: {}, notes: AUTO_NOTE };
      setS((p) => ({
        ...p,
        plan: [...p.plan.filter((x) => !removed.includes(x)), ...added],
        log: p.log.filter((e) => !gone.has(e.id)),
      }));
      const addLog = async () => {
        if (!due) return;
        const logged = remote ? await remote.addAutoLog([due]) : [{ ...due, id: crypto.randomUUID() }];
        setS((p) => ({ ...p, log: [...p.log, ...logged] }));
      };
      save((async () => {
        await remote?.replaceSlots(added, removed);
        await Promise.all(drop.map((e) => remote?.removeLog(e.id)));
        await addLog();
      })());
    },
  };
}

export type Store = ReturnType<typeof useStore>;
