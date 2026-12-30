/** Messages for the ways an emailed sign-in can fail. */

/** Supabase sends a failed link back to the app with the reason in the URL hash. Null when the hash holds no error. */
export function linkError(hash: string): string | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const code = p.get('error_code');
  if (code === 'otp_expired') return 'That sign-in link has already been used or has expired. Enter your email to get a new one.';
  const detail = p.get('error_description') ?? p.get('error');
  return code || detail ? `That sign-in link did not work (${detail ?? code}). Enter your email to get a new one.` : null;
}

export function authMessage(error: { code?: string; message: string }): string {
  if (error.code === 'over_email_send_rate_limit') return 'Too many sign-in emails were requested. Use a password instead, or wait up to an hour.';
  if (error.code === 'email_address_not_authorized') return 'The app cannot send email to that address yet.';
  if (error.code === 'otp_expired') return 'That code is wrong, already used or expired. Check the newest email, or send another.';
  if (error.code === 'invalid_credentials') return 'Wrong email or password.';
  return error.message;
}
