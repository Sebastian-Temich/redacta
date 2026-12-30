/**
 * `pnpm dane:dodaj --plik ŚCIEŻKA [--sprawdz]`: dodaje szkic listy z pliku do działającej bazy (W-19, ADR-011).
 * Testy i publikacja zostają w panelu ISKT. Kształt pliku i cofnięcie: README.md obok.
 */
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { wczytajEnvLocal } from '../dev/ustawienia.ts';
import { lezyWRepo, uruchom, wLokalnejBazie, type WBazie } from './dane.ts';
import { czytajPlikListy, Odmowa } from './plik-listy.ts';
import { wczytaj, type Liczby, type WynikWczytania } from './wczytanie.ts';

type Srodowisko = Record<string, string | undefined>;

const UZYCIE = 'Podaj plik: pnpm dane:dodaj --plik ŚCIEŻKA. Dopisz --sprawdz, żeby tylko sprawdzić go bez zapisu.';

function wczytajBajty(sciezka: string): Uint8Array {
  let prawdziwa: string;
  try {
    prawdziwa = realpathSync(sciezka);
  } catch {
    throw new Error('Nie ma pliku o tej ścieżce albo brak do niego dostępu.');
  }
  // Dowiązanie w repo do pliku poza nim też odrzucamy: łatwo je potem dodać do commita razem z treścią.
  if ([sciezka, prawdziwa].some((p) => lezyWRepo(path.dirname(p)))) {
    throw new Error('Plik leży w repo git. Repo jest publiczne, więc przenieś plik poza nie.');
  }
  try {
    return readFileSync(prawdziwa);
  } catch (blad) {
    throw new Error(`Nie udało się odczytać pliku (${(blad as NodeJS.ErrnoException).code}).`, { cause: blad });
  }
}

/** Połączenie z bazą jest zawsze lokalne. Aplikacja z innym adresem pracuje na innej bazie, więc zapis byłby pomyłką. */
export function wymagajLokalnejBazy(adres: string | undefined) {
  if (!adres) return;
  const host = URL.canParse(adres) ? new URL(adres).hostname : '';
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(host)) {
    throw new Error('SUPABASE_URL nie wskazuje lokalnej bazy. Polecenie działa tylko na lokalnej bazie tego komputera.');
  }
}

/** Błąd Postgresa może cytować dane, więc zostaje z niego tylko kod. */
function bladBazy(blad: unknown): Error {
  if (blad instanceof Odmowa) return blad;
  const { code = 'nieznany', message } = blad as { code?: string; message?: string };
  const opis =
    code === 'ECONNREFUSED' || code === 'CONNECT_TIMEOUT'
      ? 'Lokalna baza nie odpowiada. Uruchom ją: shctl db start --projekt redacta.'
      : code === '42703' || code === '42P01'
        ? 'Baza ma starszą wersję. Najpierw zastosuj nowe migracje.'
        : code === '40001' || code === '40P01'
          ? 'Ktoś w tym czasie zmieniał listy. Uruchom polecenie ponownie.'
          : // Odmowy z wyzwalaczy mają stały kod zamiast treści.
            `Baza odrzuciła zapis (${code.startsWith('RD') ? message : code}).`;
  return new Error(`Nic nie zapisano.\n${opis}`, { cause: blad });
}

const opisLiczb = (l: Liczby) =>
  `regulacje: ${l.regulacje}, przepisy: ${l.przepisy}, dokumenty testowe: ${l.dokumenty}, oczekiwany rodzaj: ${l.rodzaje}`;

function komunikat({ nowaLista, wersja, dodane, zastane }: WynikWczytania, sprawdz: boolean): string {
  const lista = nowaLista ? 'nowej listy' : 'istniejącej listy';
  const oWersji = !wersja
    ? 'Szkic: bez nowego, plik zmienia tylko dokumenty testowe.'
    : wersja.nowa
      ? `Szkic: ${sprawdz ? 'powstanie' : 'powstał'} ${wersja.numer} ${lista}.`
      : `Szkic: bez nowego, ta treść jest już w wersji ${wersja.numer}.`;
  return [
    sprawdz ? 'Plik jest poprawny. Nic nie zapisano.' : 'Wczytano plik.',
    oWersji,
    `${sprawdz ? 'Do dodania' : 'Dodane'}: ${opisLiczb(dodane)}.`,
    `Już w bazie: ${opisLiczb(zastane)}.`,
    ...(!sprawdz && wersja?.nowa ? ['Uruchom testy i opublikuj szkic w panelu ISKT.'] : []),
  ].join('\n');
}

/** `--sprawdz` robi to samo co zapis i cofa transakcję, więc sprawdza także ograniczenia bazy. */
export async function dodaj(argumenty: string[], env: Srodowisko, wBazie: WBazie): Promise<string> {
  const { values } = parseArgs({
    args: argumenty,
    options: { plik: { type: 'string' }, sprawdz: { type: 'boolean', default: false } },
  });
  if (!values.plik) throw new Error(UZYCIE);
  wymagajLokalnejBazy(env.SUPABASE_URL);
  // pnpm uruchamia skrypt w katalogu repo, a INIT_CWD to katalog, w którym wpisano polecenie.
  const plik = czytajPlikListy(wczytajBajty(path.resolve(env.INIT_CWD ?? process.cwd(), values.plik)));
  try {
    return komunikat(await wBazie((sql) => wczytaj(sql, plik), { zapisz: !values.sprawdz }), values.sprawdz);
  } catch (blad) {
    throw bladBazy(blad);
  }
}

if (import.meta.main) {
  uruchom(async () => {
    wczytajEnvLocal();
    console.log(await dodaj(process.argv.slice(2), process.env, wLokalnejBazie));
  });
}
