/** What an error report may carry: the kind of error and where in the code it happened, never household data. */

/** Removes emails, database values, tokens and URL queries from a message. */
export function scrubText(text: string): string {
  return text
    .replace(/(https?:\/\/[^\s?#"')]+)[?#][^\s"')]*/g, '$1')
    .replace(/[^\s"'<>()]+@[^\s"'<>()]+\.\w+/g, '[email]')
    .replace(/=\(.*?\)/g, '=([value])')
    .replace(/“[^”]*”|"[^"]{25,}"/g, '"[value]"')
    .replace(/\b(eyJ[\w-]+\.[\w-]+\.[\w-]+|sb_\w{20,}|[A-Fa-f0-9]{32,})\b/g, '[token]')
    .slice(0, 500);
}

interface Report {
  event_id?: string; timestamp?: number; platform?: string; level?: unknown; environment?: string; release?: string;
  sdk?: unknown; debug_meta?: unknown; tags?: unknown; message?: string;
  exception?: { values?: { type?: string; value?: string; mechanism?: unknown; stacktrace?: unknown }[] };
}

/** Keeps only the listed fields, so nothing the error library adds on its own (user, page, breadcrumbs) is sent. */
export function scrubReport<T extends object>(event: T): T {
  const e = event as Report;
  const kept: Report = {
    event_id: e.event_id, timestamp: e.timestamp, platform: e.platform, level: e.level, environment: e.environment,
    release: e.release, sdk: e.sdk, debug_meta: e.debug_meta, tags: e.tags,
    message: e.message && scrubText(e.message),
    exception: e.exception && {
      values: e.exception.values?.map((v) => ({
        type: v.type, value: v.value && scrubText(v.value), mechanism: v.mechanism, stacktrace: v.stacktrace,
      })),
    },
  };
  return kept as T;
}
