import { describe, expect, it } from 'vitest';
import { scrubReport, scrubText } from './scrub';

describe('error report scrubbing', () => {
  it('removes emails, values, tokens and URL queries', () => {
    expect(scrubText('no user a.b+c@example.com')).toBe('no user [email]');
    expect(scrubText('Key (email)=(a@b.co) already exists')).toBe('Key (email)=([value]) already exists');
    expect(scrubText('GET https://x.supabase.co/rest/v1/recipes?title=eq.Soup failed')).toBe('GET https://x.supabase.co/rest/v1/recipes failed');
    expect(scrubText('bad https://app.test/#access_token=abc')).toBe('bad https://app.test/');
    expect(scrubText(`token ${'a1'.repeat(20)}`)).toBe('token [token]');
  });
  it('drops everything not listed', () => {
    const sent = scrubReport({
      event_id: '1', user: { email: 'a@b.co' }, request: { url: 'https://x' }, breadcrumbs: [{}], extra: { a: 1 },
      exception: { values: [{ type: 'Error', value: 'for a@b.co' }] },
    });
    expect(JSON.stringify(sent)).not.toMatch(/a@b|https|breadcrumbs|extra/);
    expect(sent.exception.values[0].value).toBe('for [email]');
  });
});
