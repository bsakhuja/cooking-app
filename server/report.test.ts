import { describe, expect, it } from 'vitest';
import { reporting } from './report.js';

const request = new Request('https://app.test/api/import?x=1');

describe('server error reports', () => {
  it('reports thrown errors and 500s, and passes them on', async () => {
    const seen: string[] = [];
    const report = async (e: unknown, route: string) => { seen.push(`${route} ${(e as Error).message}`); };
    await expect(reporting(() => { throw new Error('boom'); }, report)(request)).rejects.toThrow('boom');
    expect((await reporting(() => new Response('', { status: 503 }), report)(request)).status).toBe(503);
    await reporting(() => new Response('', { status: 429 }), report)(request);
    expect(seen).toEqual(['/api/import boom', '/api/import /api/import answered 503']);
  });
});
