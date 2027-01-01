// The protocol layer against a fake database; the access rules themselves are tested in supabase/schema.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handle } from './handler.js';

const call = (body: unknown, token = 'a'.repeat(40)) =>
  handle(new Request('https://x/api/mcp', {
    method: 'POST', body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${token}` },
  }), 'https://example.invalid', 'sb_publishable_test');

describe('mcp endpoint', () => {
  // The only database call made here is the token check: one row for a live token, none for a revoked one.
  let rows: unknown[];
  beforeEach(() => {
    rows = [{ id: 'h' }];
    vi.stubGlobal('fetch', async () => Response.json(rows));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('rejects a missing token and says where to sign in', async () => {
    const res = await call({}, '');
    expect(res.status).toBe(401);
    expect(res.headers.get('www-authenticate')).toBe('Bearer resource_metadata="https://x/.well-known/oauth-protected-resource/api/mcp"');
  });
  it('rejects a revoked token', async () => {
    rows = [];
    const res = await call({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    expect(res.status).toBe(401);
    expect(res.headers.get('www-authenticate')).toContain('error="invalid_token"');
  });
  it('answers 429 once the household is over its limit', async () => {
    vi.stubGlobal('fetch', async (input: unknown) => Response.json(String(input).includes('take_agent_quota') ? false : rows));
    const res = await call({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    expect(res.status).toBe(429);
  });
  it('lists the tools', async () => {
    const res = await call({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    const names = (await res.json()).result.tools.map((t: { name: string }) => t.name);
    expect(names).toEqual(['get_week', 'search_recipes', 'get_recipe', 'save_draft_week', 'save_recipe', 'log_cook']);
  });
});
