/** Sends server faults to the same Sentry project as the web app. Off unless VITE_SENTRY_DSN is set. */
import { scrubReport } from '../src/core/scrub.js';

async function send(error: unknown, route: string): Promise<void> {
  const dsn = process.env.VITE_SENTRY_DSN;
  if (!dsn) return;
  try {
    const Sentry = await import('@sentry/node');
    if (!Sentry.getClient()) Sentry.init({
      dsn,
      environment: 'server',
      defaultIntegrations: false,
      beforeSend: (event) => scrubReport(event),
    });
    Sentry.captureException(error, { tags: { route } });
    await Sentry.flush(2000);
  } catch { /* reporting must never change the response */ }
}

/** Reports a thrown error, or an answer of 500 and up, then passes it on unchanged. */
export function reporting(handler: (request: Request) => Response | Promise<Response>, report = send) {
  return async (request: Request): Promise<Response> => {
    const route = new URL(request.url).pathname;
    try {
      const response = await handler(request);
      if (response.status >= 500) await report(new Error(`${route} answered ${response.status}`), route);
      return response;
    } catch (e) {
      await report(e, route);
      throw e;
    }
  };
}
