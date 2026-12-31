// The whole sign-in, driven by the official MCP client library, with a stand-in for the database.
import { auth, type OAuthClientProvider } from '@modelcontextprotocol/sdk/client/auth.js';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { parseAuthRequest, returnUrl } from '../src/core/oauth.js';
import { handle } from './handler.js';
import { register, resourceMetadata, serverMetadata, token } from './oauth.js';

const app = 'https://x';
const db = 'https://db.invalid';

describe('an MCP client signing in', () => {
  afterAll(() => vi.unstubAllGlobals());

  it('discovers, registers, gets a code and swaps it for a working token', async () => {
    let exchanged: Record<string, string> = {};
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/rpc/oauth_exchange')) {
        exchanged = JSON.parse(String(init?.body));
        return Response.json(true);
      }
      return Response.json([{ id: 'h' }]);
    });
    const route = async (input: string | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      const { pathname } = new URL(request.url);
      if (pathname.startsWith('/.well-known/oauth-protected-resource')) return resourceMetadata(request);
      if (pathname === '/.well-known/oauth-authorization-server') return serverMetadata(request);
      if (pathname === '/api/oauth/register') return register(request);
      if (pathname === '/api/oauth/token') return token(request, db, 'k');
      return new Response('Not found', { status: 404 });
    };

    let client: { client_id: string } | undefined, verifier = '', approvalUrl: URL | undefined, access = '';
    const provider: OAuthClientProvider = {
      redirectUrl: 'http://localhost:9999/cb',
      clientMetadata: { redirect_uris: ['http://localhost:9999/cb'], client_name: 'Test agent', token_endpoint_auth_method: 'none' },
      state: () => 'xyz',
      clientInformation: () => client,
      saveClientInformation: (c) => { client = c; },
      tokens: () => undefined,
      saveTokens: (t) => { access = t.access_token; },
      redirectToAuthorization: (u) => { approvalUrl = u; },
      saveCodeVerifier: (v) => { verifier = v; },
      codeVerifier: () => verifier,
    };

    const serverUrl = `${app}/api/mcp`;
    expect(await auth(provider, { serverUrl, fetchFn: route })).toBe('REDIRECT');
    expect(approvalUrl!.pathname).toBe('/oauth/authorize');
    const req = parseAuthRequest(approvalUrl!.search, app);
    const back = new URL(returnUrl(req, app, { code: 'the-code' }));
    expect(back.searchParams.get('state')).toBe('xyz');

    expect(await auth(provider, { serverUrl, authorizationCode: back.searchParams.get('code')!, iss: back.searchParams.get('iss')!, fetchFn: route })).toBe('AUTHORIZED');
    expect(exchanged.code).toBe('the-code');
    expect(exchanged.client).toBe(client!.client_id);

    const res = await handle(new Request(serverUrl, {
      method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${access}` },
    }), db, 'k');
    expect(res.status).toBe(200);
  });
});
