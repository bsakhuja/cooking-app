import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createClient } from '@supabase/supabase-js';
import { buildServer } from './tools.js';

/** Stateless MCP over HTTP: each request carries the token and gets its own server. */
export async function handle(request: Request, url: string, key: string): Promise<Response> {
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim() || request.headers.get('x-api-key')?.trim();
  if (!token || !/^[\x21-\x7e]{20,200}$/.test(token)) return new Response('Missing access token', { status: 401 });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { 'x-household-token': token } },
  });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await buildServer(db).connect(transport);
  return transport.handleRequest(request);
}
