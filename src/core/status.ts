import type { CookLogEntry, CookStatus, PlanSlot, Recipe } from './types.js';

/**
 * Status is derived, never stored (spec section 4):
 * cooked = 1+ log entries or manual override; planned = on a current plan and not cooked;
 * not-cooked = neither. Cooked wins over planned so a re-planned favourite still reads as cooked.
 */
export function recipeStatus(
  recipe: Recipe,
  log: CookLogEntry[],
  plan: PlanSlot[],
): CookStatus {
  if (recipe.markedCooked || log.some((e) => e.recipeId === recipe.id)) return 'cooked';
  if (plan.some((s) => s.recipeId === recipe.id)) return 'planned';
  return 'not-cooked';
}

export const STATUS_ORDER: CookStatus[] = ['cooked', 'planned', 'not-cooked'];
export const STATUS_LABEL: Record<CookStatus, string> = {
  cooked: 'Cooked',
  planned: 'Planned',
  'not-cooked': 'Not cooked',
};

export function groupByStatus(recipes: Recipe[], log: CookLogEntry[], plan: PlanSlot[]) {
  const groups: Record<CookStatus, Recipe[]> = { cooked: [], planned: [], 'not-cooked': [] };
  for (const r of recipes) groups[recipeStatus(r, log, plan)].push(r);
  return groups;
}
