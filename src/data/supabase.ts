import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_SETTINGS, type Settings, type Week } from '../core/planner';
import type { Draft } from '../core/draft';
import type { CookLogEntry, PlanSlot, Recipe } from '../core/types';
import { remoteGrocery } from './grocery';
import { toLog, toRecipe, toSlot, toWeek, fromLog, fromRecipe, fromEdit, fromWeek } from './rows';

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

/** A UUID that is always the same for the same text. */
async function idFor(text: string) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))).slice(0, 16);
  hash[6] = (hash[6] & 0x0f) | 0x80;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
  return hex.replace(/(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

export async function loadHousehold(db: SupabaseClient) {
  const mine = async () => check(await db.from('household_members').select('household_id, person_name').order('person_name')) as
    { household_id: string; person_name: string }[];
  const members = await mine();
  return members.length ? { id: members[0].household_id, people: members.map((m) => m.person_name) } : null;
}

export interface Invite { household_id: string; household_name: string; invited_by: string }

/** Households that have invited the signed-in person. Joining one is always their choice. */
export async function pendingInvites(db: SupabaseClient): Promise<Invite[]> {
  const res = await db.rpc('my_invites');
  // Missing until migration 0007 is run; setting up a household still works without it.
  if (res.error?.code === 'PGRST202') return [];
  return check(res) as Invite[];
}

export function remote(db: SupabaseClient, household: string) {
  // Removing a photo reuses file names, so downloads must not come from an old cached copy.
  let version = Date.now();
  const photoPath = (recipeId: string, n: number) => `${household}/${recipeId}/${n}.jpg`;
  return {
    async load() {
      const [recipes, log, plan, weeks, home] = await Promise.all([
        all(db, 'recipes', ['id']),
        all(db, 'cook_log', ['date', 'id']),
        all(db, 'plan_slots', ['date', 'meal', 'recipe_id']),
        all(db, 'plan_weeks', ['start_date']),
        db.from('households').select('settings').eq('id', household).single().then(check),
      ]);
      return {
        recipes: recipes.map(toRecipe), log: log.map(toLog), plan: plan.map(toSlot),
        settings: { ...DEFAULT_SETTINGS, ...(home as { settings: Partial<Settings> }).settings },
        weeks: Object.fromEntries(weeks.map((w) => [w.start_date, toWeek(w)])) as Record<string, Week>,
      };
    },
    async addRecipes(list: Recipe[]) {
      for (let i = 0; i < list.length; i += 200)
        check(await db.from('recipes').upsert(list.slice(i, i + 200).map((r) => fromRecipe(r, household))));
    },
    async updateRecipe(r: Recipe) {
      const rows = check(await db.from('recipes').update(fromEdit(r)).eq('household_id', household).eq('id', r.id).select('id'));
      if (!rows?.length) throw new Error('That recipe is no longer in your library.');
    },
    async deleteRecipe(r: Recipe) {
      // Photos first: once the recipe is gone nothing would point at them.
      if (r.photoCount) check(await db.storage.from('photos').remove(Array.from({ length: r.photoCount }, (_, n) => photoPath(r.id, n))));
      // The cook log and planned nights go with it (foreign keys).
      check(await db.from('recipes').delete().eq('household_id', household).eq('id', r.id));
    },
    async importUrl(url: string): Promise<Draft> {
      const token = (await db.auth.getSession()).data.session?.access_token;
      const res = await fetch('/api/import', {
        method: 'POST', body: JSON.stringify({ url }),
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      });
      const out = await res.json().catch(() => ({})) as { draft?: Draft; error?: string };
      if (!out.draft) throw new Error(out.error ?? `Import failed (${res.status}).`);
      return out.draft;
    },
    async addLog(e: CookLogEntry) {
      check(await db.from('cook_log').insert(fromLog(e, household)));
    },
    // The id comes from the dinner itself, so two phones opening at once add it only once.
    async addAutoLog(dinners: Omit<CookLogEntry, 'id'>[]): Promise<CookLogEntry[]> {
      const entries = await Promise.all(dinners.map(async (d) => ({ ...d, id: await idFor(`${household}|${d.recipeId}|${d.date}`) })));
      if (entries.length)
        check(await db.from('cook_log').upsert(entries.map((e) => fromLog(e, household)), { onConflict: 'id', ignoreDuplicates: true }));
      return entries;
    },
    async removeLog(id: string) {
      check(await db.from('cook_log').delete().eq('household_id', household).eq('id', id));
    },
    async rate(id: string, rating: number) {
      check(await db.from('recipes').update({ rating }).eq('household_id', household).eq('id', id));
    },
    async setFavorite(id: string, favorite: boolean) {
      check(await db.from('recipes').update({ favorite }).eq('household_id', household).eq('id', id));
    },
    grocery: remoteGrocery(db, household),
    photos: {
      async put(recipeId: string, n: number, photo: Blob) {
        const res = await db.storage.from('photos').upload(photoPath(recipeId, n), photo, { upsert: true, contentType: 'image/jpeg', cacheControl: '0' });
        // The access rules refuse an upload once the household's photo space is used up (migration 0010).
        if (res.error?.message.includes('row-level security')) throw new Error('Your photo storage is full. Remove some photos to add more.');
        check(res);
        version++;
      },
      async get(recipeId: string, n: number) {
        return check(await db.storage.from('photos').download(photoPath(recipeId, n), { cacheNonce: String(version) }, { cache: 'no-store' })) ?? undefined;
      },
      async delete(recipeId: string, n: number) {
        check(await db.storage.from('photos').remove([photoPath(recipeId, n)]));
        version++;
      },
    },
    async setPhotoCount(id: string, count: number) {
      check(await db.from('recipes').update({ photo_count: count }).eq('household_id', household).eq('id', id));
    },
    async markCooked(id: string, cooked: boolean) {
      check(await db.from('recipes').update({ marked_cooked: cooked }).eq('household_id', household).eq('id', id));
    },
    household: {
      async signOut() {
        // This browser only, so signing out here leaves the phone signed in.
        const { error } = await db.auth.signOut({ scope: 'local' });
        if (error) throw new Error(error.message);
      },
      async load() {
        const me = (await db.auth.getSession()).data.session?.user.id;
        const [members, invites] = await Promise.all([
          db.from('household_members').select('user_id, person_name, is_owner').eq('household_id', household).order('person_name').then(check),
          db.from('household_invites').select('email, person_name').eq('household_id', household).order('person_name').then(check),
        ]) as [{ user_id: string; person_name: string; is_owner: boolean }[], { email: string; person_name: string }[]];
        return {
          members: members.map((m) => ({ id: m.user_id, name: m.person_name, owner: m.is_owner, me: m.user_id === me })),
          invites: invites.map((i) => ({ email: i.email, name: i.person_name })),
        };
      },
      async invite(email: string, person_name: string) {
        const { error } = await db.from('household_invites').insert({ household_id: household, email, person_name });
        if (error) throw new Error(error.code === '23505' ? 'That email is already invited.' : error.message);
      },
      async cancelInvite(email: string) {
        check(await db.from('household_invites').delete().eq('household_id', household).eq('email', email));
      },
      async remove(member: string) {
        check(await db.rpc('remove_member', { member }));
      },
    },
    async addToken(hash: string) {
      check(await db.from('access_tokens').insert({ token_hash: hash, household_id: household }));
    },
    async revokeTokens() {
      check(await db.from('access_tokens').delete().eq('household_id', household));
    },
    // Recipes that end up with the same tags are written together.
    async setTags(recipes: { id: string; tags: string[] }[]) {
      const groups = new Map<string, string[]>();
      for (const r of recipes) {
        const key = JSON.stringify(r.tags);
        const ids = groups.get(key);
        if (ids) ids.push(r.id);
        else groups.set(key, [r.id]);
      }
      for (const [key, ids] of groups)
        for (let i = 0; i < ids.length; i += 100)
          check(await db.from('recipes').update({ tags: JSON.parse(key) }).eq('household_id', household).in('id', ids.slice(i, i + 100)));
    },
    async saveSettings(settings: Settings) {
      check(await db.from('households').update({ settings }).eq('id', household));
    },
    async saveWeek(start: string, week: Week, approved = false) {
      check(await db.from('plan_weeks').upsert(fromWeek(start, week, approved, household)));
    },
    // Adds before removing, so a failure part way never loses a planned dinner.
    async replaceSlots(added: PlanSlot[], removed: PlanSlot[]) {
      if (added.length)
        check(await db.from('plan_slots').upsert(added.map((s) => ({ household_id: household, date: s.date, meal: s.meal, recipe_id: s.recipeId }))));
      for (const s of removed)
        check(await db.from('plan_slots').delete().eq('household_id', household).eq('date', s.date).eq('meal', s.meal).eq('recipe_id', s.recipeId));
    },
  };
}
export type Remote = ReturnType<typeof remote>;
