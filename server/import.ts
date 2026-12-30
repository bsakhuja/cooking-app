import { createClient } from '@supabase/supabase-js';
import { draftFromJsonLd, jsonLdBlocks } from '../src/core/recipe-page.js';
import { fetchPage, ImportError } from './fetch-page.js';

/** Is this a signed-in user's token? Without the check the endpoint would fetch pages for anyone. */
async function signedIn(token: string, url: string, key: string) {
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return !!(await db.auth.getUser(token)).data.user;
}

export async function handleImport(request: Request, url: string, key: string, verify = signedIn, load = fetchPage): Promise<Response> {
  const reply = (status: number, value: object) => Response.json(value, { status });
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token || !(await verify(token, url, key))) return reply(401, { error: 'Sign in again to import.' });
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
