import { ujednolic } from './tekst.ts';

// Web Crypto i TextEncoder są w Wordzie, przeglądarce, Deno i Node. Pakiet nie ma typów żadnego z nich.
declare const TextEncoder: new () => { encode(tekst: string): Uint8Array };
declare const crypto: {
  subtle: {
    importKey(
      format: 'raw',
      klucz: Uint8Array,
      algorytm: { name: 'HMAC'; hash: 'SHA-256' },
      eksport: false,
      uzycie: ['sign'],
    ): Promise<object>;
    sign(algorytm: 'HMAC', klucz: object, dane: Uint8Array): Promise<ArrayBuffer>;
  };
};

/**
 * Skrót HMAC-SHA-256 ujednoliconego tekstu z kluczem organizacji, szesnastkowo. Rozpoznaje ten sam dokument
 * bez zapisywania czegokolwiek w pliku (ADR-006). Puste akapity nie mają znaczenia, kolejność akapitów ma.
 */
export async function skrotDokumentu(akapity: readonly string[], klucz: Uint8Array): Promise<string> {
  if (klucz.length === 0) throw new Error('Skrót dokumentu wymaga klucza organizacji.');
  const tekst = akapity
    .map((a) => ujednolic(a).tekst.trim())
    .filter(Boolean)
    .join('\n');
  const kluczHmac = await crypto.subtle.importKey('raw', klucz, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const skrot = await crypto.subtle.sign('HMAC', kluczHmac, new TextEncoder().encode(tekst));
  return Array.from(new Uint8Array(skrot), (b) => b.toString(16).padStart(2, '0')).join('');
}
