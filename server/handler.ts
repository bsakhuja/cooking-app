import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createClient } from '@supabase/supabase-js';
import { buildServer } from './tools.js';

/** Stateless MCP over HTTP: each request carries the token and gets its own server. */
export async function handle(request: Request, url: string, key: string): Promise<Response> {
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim() || request.headers.get('x-api-key')?.trim();
  // Tells an OAuth-capable client where to sign in.
  const unauthorized = (message: string, error = '') => new Response(message, {
    status: 401,
    headers: { 'WWW-Authenticate': `Bearer ${error}resource_metadata="${new URL(request.url).origin}/.well-known/oauth-protected-resource/api/mcp"` },
  });
  if (!token || !/^[\x21-\x7e]{20,200}$/.test(token)) return unauthorized('Missing access token');
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { 'x-household-token': token } },
  });
  // A revoked token must answer 401 so the client signs in again. A database error is left for the tools to report.
  const home = await db.from('households').select('id').maybeSingle();
  if (!home.error && !home.data) return unauthorized('This access token is not valid', 'error="invalid_token", ');
  // Only a clear "no" stops a request, so agents keep working until migration 0010 has been run.
  if ((await db.rpc('take_agent_quota')).data === false)
    return new Response('Too many requests. Try again later.', { status: 429, headers: { 'Retry-After': '3600' } });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await buildServer(db).connect(transport);
  return transport.handleRequest(request);
}
