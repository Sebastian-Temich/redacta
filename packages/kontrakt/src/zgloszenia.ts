import type { ErrorEvent } from '@sentry/browser';

type Sentry = Pick<typeof import('@sentry/browser'), 'init'>;

/** Zostawia rodzaj błędu i miejsce w kodzie; komunikaty mogą zawierać tekst dokumentu (W-14/K2). */
export function usunTresc(zdarzenie: ErrorEvent): ErrorEvent {
  return {
    type: undefined,
    event_id: zdarzenie.event_id,
    timestamp: zdarzenie.timestamp,
    platform: zdarzenie.platform,
    level: zdarzenie.level,
    release: zdarzenie.release,
    exception: {
      values: zdarzenie.exception?.values?.map((w) => ({
        type: w.type,
        stacktrace: {
          frames: w.stacktrace?.frames?.map((r) => ({
            filename: r.filename,
            function: r.function,
            lineno: r.lineno,
            colno: r.colno,
          })),
        },
      })),
    },
  };
}

/** Włącza zgłaszanie błędów tylko przy podanym DSN. Bez niego kod Sentry nie jest nawet pobierany. */
export async function uruchomZgloszenia(
  dsn: string | undefined,
  zaladuj: () => Promise<Sentry> = () => import('@sentry/browser'),
): Promise<boolean> {
  if (!dsn?.trim()) return false;
  const sentry = await zaladuj();
  sentry.init({ dsn, maxBreadcrumbs: 0, tracesSampleRate: 0, beforeSend: usunTresc });
  return true;
}
