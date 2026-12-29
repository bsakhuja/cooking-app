import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { CookLogEntry, PlanSlot, Recipe } from '../core/types';
import { toLog, toRecipe, toSlot, fromLog, fromRecipe } from './rows';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Null when no keys are set; the app then runs on localStorage. */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

// Supabase returns at most 1000 rows per request by default, and the library is larger than that.
async function all(db: SupabaseClient, table: string, order: string[]): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from(table).select('*');
    for (const column of order) q = q.order(column);
    const page = check(await q.range(from, from + 999)) as any[];
    out.push(...page);
    if (page.length < 1000) return out;
  }
}

export async function loadHousehold(db: SupabaseClient) {
  const mine = async () => check(await db.from('household_members').select('household_id, person_name').order('person_name')) as
    { household_id: string; person_name: string }[];
  let members = await mine();
  if (!members.length && check(await db.rpc('accept_invite'))) members = await mine();
  return members.length ? { id: members[0].household_id, people: members.map((m) => m.person_name) } : null;
}

export function remote(db: SupabaseClient, household: string) {
  return {
    async load() {
      const [recipes, log, plan] = await Promise.all([
        all(db, 'recipes', ['id']),
        all(db, 'cook_log', ['date', 'id']),
        all(db, 'plan_slots', ['date', 'meal', 'recipe_id']),
      ]);
      return { recipes: recipes.map(toRecipe), log: log.map(toLog), plan: plan.map(toSlot) };
    },
    async addRecipes(list: Recipe[]) {
      for (let i = 0; i < list.length; i += 200)
        check(await db.from('recipes').upsert(list.slice(i, i + 200).map((r) => fromRecipe(r, household))));
    },
    async addLog(e: CookLogEntry) {
      check(await db.from('cook_log').insert(fromLog(e, household)));
    },
    photos: {
      async put(recipeId: string, n: number, photo: Blob) {
        check(await db.storage.from('photos').upload(`${household}/${recipeId}/${n}.jpg`, photo, { upsert: true, contentType: 'image/jpeg' }));
      },
      async get(recipeId: string, n: number) {
        return check(await db.storage.from('photos').download(`${household}/${recipeId}/${n}.jpg`)) ?? undefined;
      },
    },
    async setPhotoCount(id: string, count: number) {
      check(await db.from('recipes').update({ photo_count: count }).eq('household_id', household).eq('id', id));
    },
    async markCooked(id: string, cooked: boolean) {
      check(await db.from('recipes').update({ marked_cooked: cooked }).eq('household_id', household).eq('id', id));
    },
    async plan(slot: PlanSlot) {
      check(await db.from('plan_slots').upsert({ household_id: household, date: slot.date, meal: slot.meal, recipe_id: slot.recipeId }));
    },
    async unplan(recipeId: string) {
      check(await db.from('plan_slots').delete().eq('household_id', household).eq('recipe_id', recipeId));
    },
  };
}
export type Remote = ReturnType<typeof remote>;
