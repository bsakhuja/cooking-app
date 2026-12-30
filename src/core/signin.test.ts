import { describe, expect, it } from 'vitest';
import { authMessage, linkError } from './signin';

describe('linkError', () => {
  it('explains a spent or expired link', () => {
    expect(linkError('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'))
      .toMatch(/already been used or has expired/);
  });
  it('passes on other reasons', () => {
    expect(linkError('#error=server_error&error_description=Database+error')).toMatch(/Database error/);
  });
  it('ignores ordinary URLs', () => {
    expect(linkError('')).toBeNull();
    expect(linkError('#access_token=abc&type=magiclink')).toBeNull();
  });
});

describe('authMessage', () => {
  it('rewrites known codes and keeps the rest', () => {
    expect(authMessage({ code: 'over_email_send_rate_limit', message: 'x' })).toMatch(/Too many/);
    expect(authMessage({ message: 'Network down' })).toBe('Network down');
  });
});
