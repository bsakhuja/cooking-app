import { createClient } from '@supabase/supabase-js';
import { draftFromJsonLd, jsonLdBlocks } from '../src/core/recipe-page.js';
import { fetchPage, ImportError } from './fetch-page.js';

export type Admission = 'ok' | 'signed-out' | 'limited';

/** Is this a signed-in user with imports left? Without the check the endpoint would fetch pages for anyone. */
export async function admit(token: string, url: string, key: string): Promise<Admission> {
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  if (!(await db.auth.getUser(token)).data.user) return 'signed-out';
  // Only a clear "no" stops an import, so the app keeps working until migration 0010 has been run.
  return (await db.rpc('take_import_quota')).data === false ? 'limited' : 'ok';
}

export async function handleImport(request: Request, url: string, key: string, verify = admit, load = fetchPage): Promise<Response> {
  const reply = (status: number, value: object) => Response.json(value, { status });
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  const admission = token ? await verify(token, url, key) : 'signed-out';
  if (admission === 'signed-out') return reply(401, { error: 'Sign in again to import.' });
  if (admission === 'limited') return reply(429, { error: 'You have imported a lot of links. Try again in an hour or so.' });
  try {
    const { url: address } = (await request.json().catch(() => ({}))) as { url?: unknown };
    const page = await load(String(address ?? ''));
    const draft = draftFromJsonLd(jsonLdBlocks(page.html), page.url);
    if (!draft) return reply(422, { error: 'No recipe found on that page. Add it by hand, or try the “Save recipe” bookmark.' });
    return reply(200, { draft });
  } catch (e) {
    if (e instanceof ImportError) return reply(422, { error: e.message });
    throw e;
  }
}
