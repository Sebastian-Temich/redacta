/** Wspólne sprawdzenia kształtu danych. Wewnętrzne: index.ts ich nie eksportuje. */
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** 32 bajty szesnastkowo: skrót, klucz albo token. */
export const HEX_64 = /^[0-9a-f]{64}$/;

export const czyObiekt = (w: unknown): w is Record<string, unknown> => typeof w === 'object' && w !== null && !Array.isArray(w);
export const pasuje = (w: unknown, wzor: RegExp) => typeof w === 'string' && wzor.test(w);
export const jednaZ = (w: unknown, lista: readonly string[]) => typeof w === 'string' && lista.includes(w);
export const czyTekst = (w: unknown): w is string => typeof w === 'string';
export const czyTekstAlboNull = (w: unknown) => w === null || typeof w === 'string';
export const czyLiczbaOdZera = (w: unknown) => Number.isInteger(w) && (w as number) >= 0;
/** Obiekt z samymi znanymi polami. */
export const czyZPolami = (w: unknown, pola: readonly string[]): w is Record<string, unknown> =>
  czyObiekt(w) && Object.keys(w).every((k) => pola.includes(k));
