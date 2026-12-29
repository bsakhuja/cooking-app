import { handle } from '../server/handler.js';

const serve = (request: Request) => {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  return url && key ? handle(request, url, key) : new Response('Supabase is not configured', { status: 500 });
};
export const GET = serve;
export const POST = serve;
export const DELETE = serve;
