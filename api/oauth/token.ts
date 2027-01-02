import { token } from '../../server/oauth.js';
import { reporting } from '../../server/report.js';

export { preflight as OPTIONS } from '../../server/oauth.js';
export const POST = reporting((request: Request) => {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  return url && key ? token(request, url, key) : new Response('Supabase is not configured', { status: 500 });
});
