import { SCIEZKI_SESJI, type OdpowiedzBledu, type OdpowiedzSesji } from '@redacta/kontrakt';
import { zapomnijDane } from './pamiec.ts';

/** Odmowa API albo brak połączenia (`status` 0). */
export class BladZadania extends Error {
  readonly status: number;
  readonly kod: string;
  readonly szczegoly: string | undefined;

  constructor(status: number, kod: string, szczegoly?: string) {
    super(kod);
    this.name = 'BladZadania';
    this.status = status;
    this.kod = kod;
    this.szczegoly = szczegoly;
  }
}

interface Tokeny {
  token: string;
  token_odnowienia: string;
}

const KLUCZ = 'redacta.iskt.sesja';
const LIMIT_CZASU_MS = 20_000;

/** Tokeny żyją tylko w tej karcie przeglądarki; po jej zamknięciu trzeba zalogować się ponownie. */
export function tokeny(): Tokeny | undefined {
  const zapis = sessionStorage.getItem(KLUCZ);
  return zapis ? (JSON.parse(zapis) as Tokeny) : undefined;
}

export function zapamietaj({ token, token_odnowienia }: OdpowiedzSesji) {
  sessionStorage.setItem(KLUCZ, JSON.stringify({ token, token_odnowienia }));
}

/** Koniec sesji: następna osoba w tej karcie nie może zobaczyć danych poprzedniej. */
export function zapomnij() {
  sessionStorage.removeItem(KLUCZ);
  zapomnijDane();
}

/** Zdarzenia dla dostawcy sesji: koniec sesji albo zmiana ról w trakcie pracy. */
type Zdarzenie = 'koniec' | 'uprawnienia';
const sluchacze = new Set<(z: Zdarzenie) => void>();
export function nasluchuj(f: (z: Zdarzenie) => void) {
  sluchacze.add(f);
  return () => void sluchacze.delete(f);
}
const powiadom = (z: Zdarzenie) => sluchacze.forEach((f) => f(z));

/** `plik`: treść udanej odpowiedzi to `Blob`, a nie JSON. */
async function wyslij<W>(
  metoda: string, sciezka: string, tresc: unknown, token: string | undefined, plik = false,
): Promise<W> {
  let odpowiedz: Response;
  let dane: unknown;
  try {
    odpowiedz = await fetch(sciezka, {
      method: metoda,
      headers: {
        ...(tresc === undefined ? {} : { 'content-type': 'application/json' }),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(tresc === undefined ? {} : { body: JSON.stringify(tresc) }),
      signal: AbortSignal.timeout(LIMIT_CZASU_MS),
    });
    if (plik && odpowiedz.ok) return (await odpowiedz.blob()) as W;
    const tekst = await odpowiedz.text();
    dane = tekst ? JSON.parse(tekst) : undefined;
  } catch {
    throw new BladZadania(0, 'brak_polaczenia');
  }
  if (odpowiedz.ok) return dane as W;
  const { kod, szczegoly } = (dane ?? {}) as Partial<OdpowiedzBledu>;
  throw new BladZadania(odpowiedz.status, kod ?? 'blad_serwera', szczegoly);
}

let odnawianie: Promise<void> | undefined;

/** Token odnowienia działa raz, więc równoczesne zapytania czekają na jedno odnowienie. */
function odnow(): Promise<void> {
  odnawianie ??= wyslij<OdpowiedzSesji>('POST', SCIEZKI_SESJI.odnow, { token_odnowienia: tokeny()?.token_odnowienia }, undefined)
    .then(zapamietaj)
    .finally(() => (odnawianie = undefined));
  return odnawianie;
}

/**
 * Zapytanie do API. Zapis unieważnia zapamiętane dane także po błędzie, bo mógł się wykonać mimo utraty odpowiedzi.
 * Pobranie pliku też, bo zostawia wpis w dzienniku.
 */
export async function zadanie<W = unknown>(metoda: string, sciezka: string, tresc?: unknown, plik = false): Promise<W> {
  try {
    return await zOdnowieniem<W>(metoda, sciezka, tresc, plik);
  } catch (blad) {
    // Tutaj, bo odmowa może przyjść także na zapytanie ponowione po odnowieniu tokenu.
    if (blad instanceof BladZadania && (blad.kod === 'brak_drugiego_skladnika' || blad.kod === 'brak_roli')) {
      zapomnijDane();
      powiadom('uprawnienia');
    }
    throw blad;
  } finally {
    if (metoda !== 'GET' || plik) zapomnijDane();
  }
}

/** Po wygaśnięciu tokenu (godzina) odnawia sesję i ponawia zapytanie raz. */
async function zOdnowieniem<W>(metoda: string, sciezka: string, tresc: unknown, plik: boolean): Promise<W> {
  const token = tokeny()?.token;
  try {
    return await wyslij<W>(metoda, sciezka, tresc, token, plik);
  } catch (blad) {
    if (!(blad instanceof BladZadania) || !token) throw blad;
    if (blad.status !== 401) throw blad;
    try {
      // Inne zapytanie mogło już odnowić sesję.
      if (tokeny()?.token === token) await odnow();
      return await wyslij<W>(metoda, sciezka, tresc, tokeny()?.token, plik);
    } catch (drugi) {
      if (drugi instanceof BladZadania && drugi.status === 401) {
        zapomnij();
        powiadom('koniec');
      }
      throw drugi;
    }
  }
}

/** Pobiera plik z tą samą sesją co zapytania i zapisuje go w folderze pobranych. Zwykły odnośnik nie miałby tokenu. */
export async function pobierzPlik(sciezka: string, nazwa: string): Promise<void> {
  const adres = URL.createObjectURL(await zadanie<Blob>('GET', sciezka, undefined, true));
  const odnosnik = document.createElement('a');
  odnosnik.href = adres;
  odnosnik.download = nazwa;
  odnosnik.click();
  // Safari zaczyna zapis dopiero po kliknięciu, więc adres musi chwilę działać.
  setTimeout(() => URL.revokeObjectURL(adres), 10_000);
}
