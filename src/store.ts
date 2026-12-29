import { useEffect, useState } from 'react';
import { parseCrouton, type ImportResult } from './core/crouton';
import { SAMPLE_LOG, SAMPLE_PLAN, SAMPLE_RECIPES } from './core/sample';
import type { CookLogEntry, PlanSlot, Recipe } from './core/types';
import { readLocal, writeLocal } from './data/local';
import type { Remote } from './data/supabase';

interface State { recipes: Recipe[]; log: CookLogEntry[]; plan: PlanSlot[]; people: string[] }
const sample: State = { recipes: SAMPLE_RECIPES, log: SAMPLE_LOG, plan: SAMPLE_PLAN, people: ['Person A', 'Person B'] };

const today = () => new Date().toLocaleDateString('en-CA'); // local YYYY-MM-DD, not UTC

/** Without a remote, data lives in localStorage. With one, changes apply on screen first and then save. */
export function useStore(remote?: Remote, people?: string[]) {
  const [s, setS] = useState<State>(() => (remote ? { recipes: [], log: [], plan: [], people: people ?? [] } : sample));
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = remote ? remote.load() : readLocal<State>();
    load
      .then((data) => { setS((p) => ({ ...p, ...data })); setLoading(false); })
      // On failure stay in the loading state for writes, so sample data never overwrites a saved library.
      .catch((e: Error) => setError(`Could not load: ${e.message}`));
  }, [remote]);

  useEffect(() => {
    if (remote || loading) return;
    writeLocal(s).catch(() => setError('Browser storage failed; changes will not be kept.'));
  }, [s, remote, loading]);

  const save = (op?: Promise<void>) => op?.catch((e: Error) => setError(`Not saved, reload and retry: ${e.message}`));

  return {
    ...s,
    error,
    loading,
    local: !remote,
    async importCrouton(json: unknown): Promise<ImportResult> {
      const res = parseCrouton(json, s.recipes);
      await remote?.addRecipes(res.recipes);
      setS((p) => ({ ...p, recipes: [...p.recipes, ...res.recipes] }));
      return res;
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
    logCook(recipeId: string, ratings: Record<string, number>, notes?: string) {
      const entry: CookLogEntry = { id: crypto.randomUUID(), recipeId, date: today(), ratings, notes };
      setS((p) => ({ ...p, log: [...p.log, entry] }));
      save(remote?.addLog(entry));
    },
    markCooked(id: string) {
      setS((p) => ({ ...p, recipes: p.recipes.map((r) => (r.id === id ? { ...r, markedCooked: true } : r)) }));
      save(remote?.markCooked(id));
    },
    togglePlan(id: string) {
      const on = s.plan.some((x) => x.recipeId === id);
      const slot: PlanSlot = { date: today(), meal: 'dinner', recipeId: id };
      setS((p) => ({ ...p, plan: on ? p.plan.filter((x) => x.recipeId !== id) : [...p.plan, slot] }));
      save(on ? remote?.unplan(id) : remote?.plan(slot));
    },
  };
}
