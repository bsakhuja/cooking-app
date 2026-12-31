/**
 * The parts of OAuth that the server and the approval screen share. Apps register themselves, so nothing
 * here proves who an app is: the person approving must be shown where the code will be sent.
 */
export type Client = { name: string; redirectUris: string[] };

const BLOCKED = new Set(['javascript:', 'data:', 'file:', 'vbscript:', 'blob:', 'about:']);
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** https anywhere, http only back to the same computer, or an app's own scheme such as cursor://. */
export function allowedRedirect(uri: string): boolean {
  if (uri.length > 500) return false;
  try {
    const u = new URL(uri);
    if (u.hash || u.username || u.password || BLOCKED.has(u.protocol)) return false;
    return u.protocol !== 'http:' || LOOPBACK.has(u.hostname);
  } catch {
    return false;
  }
}

/** Exact match, except that a local app may pick a different port each time (RFC 8252). */
export function redirectMatches(registered: string, asked: string): boolean {
  if (registered === asked) return true;
  if (!allowedRedirect(asked)) return false;
  const a = new URL(registered), b = new URL(asked);
  if (a.protocol !== 'http:' || !LOOPBACK.has(a.hostname)) return false;
  a.port = b.port = '';
  return a.href === b.href;
}

// The client id carries the registration itself, so nothing has to be stored.
export function encodeClient(c: Client): string {
  const bytes = new TextEncoder().encode(JSON.stringify([c.name, c.redirectUris]));
  return `app_${btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

export function decodeClient(id: string): Client | null {
  if (!id.startsWith('app_') || id.length > 8000) return null;
  try {
    const bin = atob(id.slice(4).replace(/-/g, '+').replace(/_/g, '/'));
    const [name, redirectUris] = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    if (typeof name !== 'string' || !Array.isArray(redirectUris) || !redirectUris.every((u) => typeof u === 'string' && allowedRedirect(u))) return null;
    return { name, redirectUris };
  } catch {
    return null;
  }
}

export type AuthRequest = { client: Client; clientId: string; redirectUri: string; challenge: string; state: string | null };

/** Reads the query of an approval link. Throws rather than sending anyone to an address that was not registered. */
export function parseAuthRequest(query: string, origin: string): AuthRequest {
  const q = new URLSearchParams(query);
  const clientId = q.get('client_id') ?? '';
  const redirectUri = q.get('redirect_uri') ?? '';
  const client = decodeClient(clientId);
  if (!client) throw new Error('This link does not come from a registered app.');
  if (!client.redirectUris.some((u) => redirectMatches(u, redirectUri))) throw new Error('The return address does not match the one the app registered.');
  const challenge = q.get('code_challenge') ?? '';
  if (q.get('response_type') !== 'code' || q.get('code_challenge_method') !== 'S256' || !/^[\w-]{43}$/.test(challenge))
    throw new Error('The app asked for a sign-in this server does not support.');
  const resource = q.get('resource');
  if (resource && resource.replace(/\/$/, '') !== `${origin}/api/mcp` && resource.replace(/\/$/, '') !== origin)
    throw new Error('The app asked for access to a different server.');
  return { client, clientId, redirectUri, challenge, state: q.get('state') };
}

/** Where to send the browser after the person answers. */
export function returnUrl(req: AuthRequest, origin: string, result: { code: string } | { error: string }): string {
  const u = new URL(req.redirectUri);
  for (const [k, v] of Object.entries(result)) u.searchParams.set(k, v);
  if (req.state !== null) u.searchParams.set('state', req.state);
  u.searchParams.set('iss', origin);
  return u.href;
}
