import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { OdpowiedzBledu } from '../../../packages/kontrakt/src/index.ts';

/** Oczekiwana odmowa: kod dla aplikacji i status HTTP. Pozostałe wyjątki to 500 bez treści. */
export class BladApi extends Error {
  readonly status: ContentfulStatusCode;
  readonly tresc: OdpowiedzBledu;

  constructor(status: ContentfulStatusCode, kod: string, reszta: Omit<OdpowiedzBledu, 'kod'> = {}) {
    super(kod);
    this.name = 'BladApi';
    this.status = status;
    this.tresc = { kod, ...reszta };
  }
}

const STANY_SQL: Record<string, ContentfulStatusCode> = {
  RD401: 401,
  RD403: 403,
  RD404: 404,
  RD409: 409,
  RD422: 422,
  RD429: 429,
};

/** Zamienia odmowę z funkcji SQL (redacta.odmow) na odpowiedź API, a inne błędy zostawia. */
export function zBazy(blad: unknown): unknown {
  if (typeof blad !== 'object' || blad === null) return blad;
  const { code, message, detail } = blad as { code?: unknown; message?: unknown; detail?: unknown };
  const status = typeof code === 'string' ? STANY_SQL[code] : undefined;
  if (!status || typeof message !== 'string') return blad;
  return new BladApi(status, message, typeof detail === 'string' && detail ? { szczegoly: detail } : {});
}
