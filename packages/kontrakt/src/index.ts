/** Umowa między API a aplikacjami: ścieżki i kształt odpowiedzi. */
export * from './dostep.ts';
export * from './konto.ts';
export * from './lista.ts';
export * from './panel.ts';
export * from './sprawdzenia.ts';
export type * from './admin.ts';
export * from './oczekujace.ts';
export * from './redakcja.ts';
export * from './zapisy.ts';

export const SCIEZKA_ZDROWIA = '/api/health';

export interface OdpowiedzZdrowia {
  status: 'ok';
  usluga: 'redacta-api';
}

export function czyOdpowiedzZdrowia(dane: unknown): dane is OdpowiedzZdrowia {
  if (typeof dane !== 'object' || dane === null) return false;
  const d = dane as Record<string, unknown>;
  return d.status === 'ok' && d.usluga === 'redacta-api';
}
