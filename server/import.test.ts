import { describe, expect, it } from 'vitest';
import { checkUrl, fetchPage, isPublicAddress } from './fetch-page.js';
import { handleImport } from './import.js';

describe('address checks', () => {
  it('refuses internal and reserved addresses', () => {
    for (const a of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.0.1', '172.20.0.1', '100.64.0.1', '0.0.0.0', '::1', '::', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '64:ff9b::a00:1', '2002:7f00:1::'])
      expect(isPublicAddress(a), a).toBe(false);
    expect(isPublicAddress('93.184.216.34')).toBe(true);
    expect(isPublicAddress('2606:4700::1111')).toBe(true);
  });
  it('refuses odd URLs before connecting', () => {
    for (const u of ['file:///etc/passwd', 'http://127.1/', 'http://0x7f000001/', 'http://[::1]/', 'http://example.com:8080/', 'http://u:p@example.com/', 'https://cooking.nytimes.com/recipes/1', 'nope'])
      expect(() => checkUrl(u), u).toThrow();
  });
  it('refuses a name that resolves to an internal address', async () => {
    await expect(fetchPage('http://localhost/')).rejects.toThrow('Could not reach that page.');
  });
});

const call = (token: string, load: Parameters<typeof handleImport>[4]) =>
  handleImport(new Request('https://x/api/import', { method: 'POST', body: '{"url":"https://example.com/r"}', headers: { authorization: `Bearer ${token}` } }),
    'u', 'k', async (t) => (t === 'good' || t === 'busy' ? (t === 'good' ? 'ok' : 'limited') : 'signed-out'), load);

describe('import endpoint', () => {
  const page = async () => ({ url: 'https://example.com/r', html: '<script type="application/ld+json">{"@type":"Recipe","name":"Soup"}</script>' });
  it('stops at the limit before fetching anything', async () => {
    let fetched = false;
    expect((await call('busy', async () => { fetched = true; return page(); })).status).toBe(429);
    expect(fetched).toBe(false);
  });
  it('needs a signed-in user before fetching anything', async () => {
    let fetched = false;
    expect((await call('bad', async () => { fetched = true; return page(); })).status).toBe(401);
    expect(fetched).toBe(false);
  });
  it('returns a draft, or says there is no recipe', async () => {
    expect((await (await call('good', page)).json()).draft.title).toBe('Soup');
    expect((await call('good', async () => ({ url: 'https://example.com/r', html: '' }))).status).toBe(422);
  });
});
