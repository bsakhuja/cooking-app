/** OAuth 2.1 for MCP clients: discovery, self-registration and swapping a code for an access token. */
import { createClient } from '@supabase/supabase-js';
import { allowedRedirect, encodeClient } from '../src/core/oauth.js';

// No cookies are involved, so any origin may call these.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, MCP-Protocol-Version',
};

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { ...CORS, 'Cache-Control': 'no-store' } });
const fail = (error: string, error_description: string, status = 400) => reply({ error, error_description }, status);

export const preflight = () => new Response(null, { status: 204, headers: CORS });

export function resourceMetadata(request: Request): Response {
  const { origin } = new URL(request.url);
  return reply({ resource: `${origin}/api/mcp`, authorization_servers: [origin], bearer_methods_supported: ['header'], resource_name: 'Simmer & Fig' });
}

export function serverMetadata(request: Request): Response {
  const { origin } = new URL(request.url);
  return reply({
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/api/oauth/token`,
    registration_endpoint: `${origin}/api/oauth/register`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    authorization_response_iss_parameter_supported: true,
  });
}

export async function register(request: Request): Promise<Response> {
  const text = await request.text();
  let body: { redirect_uris?: unknown; client_name?: unknown };
  try {
    if (text.length > 20_000) throw new Error('too large');
    body = JSON.parse(text) ?? {};
  } catch {
    return fail('invalid_client_metadata', 'Send a JSON registration.');
  }
  const uris = body.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > 10 || !uris.every((u) => typeof u === 'string' && allowedRedirect(u)))
    return fail('invalid_redirect_uri', 'redirect_uris must be https, localhost or an app scheme.');
  const name = (typeof body.client_name === 'string' && body.client_name.trim().slice(0, 100)) || 'An app';
  const clientId = encodeClient({ name, redirectUris: uris });
  if (clientId.length > 8000) return fail('invalid_client_metadata', 'The registration is too long.');
  return reply({
    client_id: clientId, client_name: name, redirect_uris: uris,
    grant_types: ['authorization_code'], response_types: ['code'], token_endpoint_auth_method: 'none',
  }, 201);
}

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

export async function token(request: Request, url: string, key: string): Promise<Response> {
  const text = await request.text();
  const form = new URLSearchParams(text.length > 20_000 ? '' : text);
  if (form.get('grant_type') !== 'authorization_code') return fail('unsupported_grant_type', 'Only authorization_code is supported.');
  const [code, verifier, client, redirect] = ['code', 'code_verifier', 'client_id', 'redirect_uri'].map((k) => form.get(k) ?? '');
  if (!code || !client || !redirect || !/^[\w.~-]{43,128}$/.test(verifier)) return fail('invalid_request', 'Missing code, code_verifier, client_id or redirect_uri.');

  const access = `cook_${hex(crypto.getRandomValues(new Uint8Array(32)))}`;
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc('oauth_exchange', {
    code, verifier, client, redirect,
    new_token_hash: hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(access))),
  });
  if (error) return fail('server_error', 'Could not check the code.', 500);
  if (data !== true) return fail('invalid_grant', 'The code is wrong, used or expired.');
  // 90 days, matching the default on access_tokens (migration 0010). There is no refresh token: the app asks again.
  return reply({ access_token: access, token_type: 'Bearer', expires_in: 90 * 24 * 60 * 60 });
}
