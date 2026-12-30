import { handleImport } from '../server/import.js';

export const POST = (request: Request) => {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  return url && key ? handleImport(request, url, key) : new Response('Supabase is not configured', { status: 500 });
};
