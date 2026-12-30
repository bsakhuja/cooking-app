// The protocol layer against a fake database; the access rules themselves are tested in supabase/schema.test.ts.
import { describe, expect, it } from 'vitest';
import { handle } from './handler.js';

const call = (body: unknown, token = 'a'.repeat(40)) =>
  handle(new Request('https://x/api/mcp', {
    method: 'POST', body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${token}` },
  }), 'https://example.invalid', 'sb_publishable_test');

describe('mcp endpoint', () => {
  it('rejects a missing token', async () => {
    expect((await call({}, '')).status).toBe(401);
  });
  it('lists the tools', async () => {
    const res = await call({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    const names = (await res.json()).result.tools.map((t: { name: string }) => t.name);
    expect(names).toEqual(['get_week', 'search_recipes', 'get_recipe', 'save_draft_week', 'save_recipe', 'log_cook']);
  });
});
