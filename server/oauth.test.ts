import { describe, expect, it } from 'vitest';
import { allowedRedirect, decodeClient, parseAuthRequest, redirectMatches, returnUrl } from '../src/core/oauth.js';
import { register, resourceMetadata, serverMetadata, token } from './oauth.js';

const post = (body: string) => new Request('https://x/p', { method: 'POST', body });
const challenge = 'a'.repeat(43);

describe('oauth', () => {
  it('describes itself from the address it was reached on', async () => {
    expect((await resourceMetadata(new Request('https://x/a')).json()).resource).toBe('https://x/api/mcp');
    const meta = await serverMetadata(new Request('https://x/a')).json();
    expect(meta).toMatchObject({ issuer: 'https://x', authorization_endpoint: 'https://x/oauth/authorize', code_challenge_methods_supported: ['S256'] });
  });

  it('accepts only safe return addresses', () => {
    for (const ok of ['https://chatgpt.com/cb', 'http://localhost:33418/cb', 'http://127.0.0.1/cb', 'cursor://anysphere/cb'])
      expect(allowedRedirect(ok), ok).toBe(true);
    for (const bad of ['http://evil.example/cb', 'javascript:alert(1)', 'data:text/html,x', 'https://u:p@x.example/', 'https://x.example/#f', 'nope'])
      expect(allowedRedirect(bad), bad).toBe(false);
    expect(redirectMatches('http://localhost:1/cb', 'http://localhost:2/cb')).toBe(true);
    expect(redirectMatches('https://a.example/cb', 'https://a.example:444/cb')).toBe(false);
  });

  it('registers an app and reads its approval link', async () => {
    const res = await register(post(JSON.stringify({ client_name: 'Agént', redirect_uris: ['https://a.example/cb'] })));
    expect(res.status).toBe(201);
    const { client_id } = await res.json();
    expect(decodeClient(client_id)).toEqual({ name: 'Agént', redirectUris: ['https://a.example/cb'] });
    const q = new URLSearchParams({ client_id, redirect_uri: 'https://a.example/cb', response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256', state: 's', resource: 'https://x/api/mcp' });
    const req = parseAuthRequest(q.toString(), 'https://x');
    expect(returnUrl(req, 'https://x', { code: 'c' })).toBe('https://a.example/cb?code=c&state=s&iss=https%3A%2F%2Fx');
    for (const [k, v] of [['redirect_uri', 'https://evil.example/cb'], ['code_challenge_method', 'plain'], ['resource', 'https://other/api/mcp'], ['client_id', 'zzz']])
      expect(() => parseAuthRequest(new URLSearchParams([...q, [k, v]].filter(([a, b]) => a !== k || b === v) as [string, string][]).toString(), 'https://x')).toThrow();
  });

  it('refuses bad registrations and token requests', async () => {
    expect((await register(post('{"redirect_uris":["javascript:1"]}'))).status).toBe(400);
    expect((await register(post('null'))).status).toBe(400);
    expect((await (await token(post('grant_type=password'), 'https://example.invalid', 'k')).json()).error).toBe('unsupported_grant_type');
    expect((await (await token(post('grant_type=authorization_code&code=c'), 'https://example.invalid', 'k')).json()).error).toBe('invalid_request');
  });
});
