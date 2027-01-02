/** A person's own account: a copy of the data, and deleting it all. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { strToU8, zip, type Zippable } from 'fflate';

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

// Every table that holds household data, with an order that keeps pages stable. Token hashes are left out.
const TABLES: Record<string, string[]> = {
  households: ['id'],
  household_members: ['person_name'],
  household_invites: ['email'],
  recipes: ['id'],
  cook_log: ['date', 'id'],
  plan_weeks: ['start_date'],
  plan_slots: ['date', 'meal', 'recipe_id'],
  grocery_items: ['id'],
};

// Supabase returns at most 1000 rows per request.
async function rows(db: SupabaseClient, table: string, order: string[]) {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from(table).select('*');
    for (const column of order) q = q.order(column);
    const page = check(await q.range(from, from + 999)) as any[];
    out.push(...page);
    if (page.length < 1000) return out;
  }
}

/** A zip of data.json and the recipe photos. Row security limits it to the caller's household. */
export async function exportData(db: SupabaseClient, progress: (done: number, total: number) => void): Promise<Blob> {
  const user = check(await db.auth.getUser() as any) as { user: { email?: string } };
  const data: Record<string, any> = { exported: new Date().toISOString(), email: user.user.email };
  for (const [table, order] of Object.entries(TABLES)) data[table] = await rows(db, table, order);

  const photos = data.recipes.flatMap((r: any) =>
    Array.from({ length: r.photo_count ?? 0 }, (_, n) => ({ path: `${r.household_id}/${r.id}/${n}.jpg`, name: `photos/${r.id}/${n}.jpg` })));
  const files: Zippable = {};
  const missing: string[] = [];
  let next = 0, done = 0;
  // A few at a time: a large library has well over a thousand.
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < photos.length) {
      const p = photos[next++];
      const { data: blob } = await db.storage.from('photos').download(p.path);
      // Already compressed, so stored as they are.
      if (blob) files[p.name] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
      else missing.push(p.name);
      progress(++done, photos.length);
    }
  }));
  if (missing.length) data.photos_not_downloaded = missing;
  files['data.json'] = strToU8(JSON.stringify(data, null, 2));
  const bytes = await new Promise<Uint8Array>((resolve, reject) => zip(files, (e, out) => (e ? reject(e) : resolve(out))));
  return new Blob([bytes as BlobPart], { type: 'application/zip' });
}

export const DELETED = 'account-deleted';

/**
 * Deletes the signed-in person's account, and their household if nobody else can sign in to it.
 * Needs migration 0011.
 */
export async function deleteAccount(db: SupabaseClient) {
  // Photo files first, through the storage API. The list is empty when the household is shared.
  for (;;) {
    const paths = check(await db.rpc('my_photo_paths')) as string[];
    if (!paths.length) break;
    const removed = check(await db.storage.from('photos').remove(paths));
    if (!removed?.length) throw new Error('Your photos could not be deleted. Try again.');
  }
  check(await db.rpc('delete_account'));
  // Read by the sign-in screen, which appears as soon as the session is dropped.
  sessionStorage.setItem(DELETED, 'yes');
  // The account is already gone, so this only forgets the sign-in on this device.
  await db.auth.signOut({ scope: 'local' });
}
