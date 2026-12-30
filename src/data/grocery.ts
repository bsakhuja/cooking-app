import type { SupabaseClient } from '@supabase/supabase-js';
import type { GroceryMark } from '../core/grocery';
import { idbGet, idbPut } from './idb';

export interface GroceryStore {
  list(week: string): Promise<GroceryMark[]>;
  /** One row per item, so two phones ticking different items never overwrite each other. */
  save(week: string, mark: GroceryMark): Promise<void>;
  remove(week: string, key: string): Promise<void>;
}

export const localGrocery: GroceryStore = {
  list: async (week) => (await idbGet<GroceryMark[]>('state', `grocery:${week}`)) ?? [],
  async save(week, mark) {
    const rest = (await this.list(week)).filter((m) => m.key !== mark.key);
    await idbPut('state', `grocery:${week}`, [...rest, mark]);
  },
  async remove(week, key) {
    await idbPut('state', `grocery:${week}`, (await this.list(week)).filter((m) => m.key !== key));
  },
};

export function remoteGrocery(db: SupabaseClient, household: string): GroceryStore {
  const fail = (error: { message: string } | null) => { if (error) throw new Error(error.message); };
  return {
    async list(week) {
      const { data, error } = await db.from('grocery_items').select('item_key, name, quantity, checked, manual')
        .eq('household_id', household).eq('week_start', week).order('item_key');
      fail(error);
      return (data ?? []).map((x) => ({ key: x.item_key, name: x.name, amount: x.quantity ?? '', checked: x.checked, manual: x.manual }));
    },
    async save(week, m) {
      fail((await db.from('grocery_items').upsert(
        { household_id: household, week_start: week, item_key: m.key, name: m.name, quantity: m.amount, checked: m.checked, manual: m.manual },
        { onConflict: 'household_id,week_start,item_key' },
      )).error);
    },
    async remove(week, key) {
      fail((await db.from('grocery_items').delete().eq('household_id', household).eq('week_start', week).eq('item_key', key)).error);
    },
  };
}
