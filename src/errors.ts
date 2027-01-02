/** Error alerts through Sentry's free plan. Off unless VITE_SENTRY_DSN is set. */
import { scrubReport } from './core/scrub';

const dsn = (import.meta.env.VITE_SENTRY_DSN as string | undefined) || '';

// Loaded on demand, so builds without a DSN do not carry the library.
const sentry = dsn ? import('./sentry').then((s) => {
  s.init({
    dsn,
    environment: location.hostname === 'localhost' ? 'development' : 'web',
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    // A phone losing signal is not a fault in the app.
    ignoreErrors: ['Failed to fetch', 'Load failed', 'NetworkError', 'AbortError'],
    beforeBreadcrumb: () => null,
    beforeSend: (event) => scrubReport(event),
  });
  return s;
}).catch(() => null) : null;

/** For errors the app catches and shows. Uncaught ones are reported without this. */
export function reportError(error: unknown): void {
  sentry?.then((s) => s?.captureException(error));
}
