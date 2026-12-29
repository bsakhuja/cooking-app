import { useEffect, useState } from 'react';
import { parseCrouton, type ImportResult } from './core/crouton';
import { SAMPLE_LOG, SAMPLE_PLAN, SAMPLE_RECIPES } from './core/sample';
import type { CookLogEntry, PlanSlot, Recipe } from './core/types';

/** Local-only persistence (localStorage). Swapped for the hosted database once hosting is decided. */
interface State { recipes: Recipe[]; log: CookLogEntry[]; plan: PlanSlot[]; people: string[] }
const KEY = 'cooking-app:v1';
const initial: State = { recipes: SAMPLE_RECIPES, log: SAMPLE_LOG, plan: SAMPLE_PLAN, people: ['Person A', 'Person B'] };

function load(): State {
  try { return { ...initial, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return initial; }
}

export function useStore() {
  const [s, setS] = useState<State>(load);
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(s)), [s]);
  return {
    ...s,
    importCrouton(json: unknown): ImportResult {
      const res = parseCrouton(json, s.recipes);
      setS((p) => ({ ...p, recipes: [...p.recipes, ...res.recipes] }));
      return res;
    },
    clearSamples: () => setS((p) => ({ ...p, recipes: p.recipes.filter((r) => !r.id.startsWith('s')), log: [], plan: [] })),
    logCook(recipeId: string, ratings: Record<string, number>, notes?: string) {
      const entry: CookLogEntry = { id: crypto.randomUUID(), recipeId, date: new Date().toISOString().slice(0, 10), ratings, notes };
      setS((p) => ({ ...p, log: [...p.log, entry] }));
    },
    markCooked: (id: string) => setS((p) => ({ ...p, recipes: p.recipes.map((r) => (r.id === id ? { ...r, markedCooked: true } : r)) })),
    togglePlan(id: string) {
      setS((p) => {
        const on = p.plan.some((x) => x.recipeId === id);
        const date = new Date().toISOString().slice(0, 10);
        return { ...p, plan: on ? p.plan.filter((x) => x.recipeId !== id) : [...p.plan, { date, meal: 'dinner', recipeId: id }] };
      });
    },
    setPeople: (people: string[]) => setS((p) => ({ ...p, people })),
  };
}
