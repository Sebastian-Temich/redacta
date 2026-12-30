import { BladWorda, kodBledu, type DokumentWorda } from '../../word/interfejs.ts';
import { opiszPakiet, zamienWPakiecie } from '../../word/pakiet.ts';
import type { Pamiec } from './pamiec.ts';
import { ETYKIETY, KOTWICA } from './umowa.ts';

export type Wynik =
  | { stan: 'niesprawdzone' }
  /** Word nie zgłosił błędu, ale skutek musi zobaczyć człowiek. */
  | { stan: 'potwierdz'; szczegoly: string }
  | { stan: 'dziala'; szczegoly: string }
  | { stan: 'blad'; kod: string; szczegoly: string };

/** Wszystko, czego próby używają poza samym dokumentem; testy podają atrapy. */
export interface Otoczenie {
  word: DokumentWorda;
  pamiec: Pamiec;
  pobierzPlik(plik: Blob, nazwa: string): void;
  utworzPdf(): Promise<Blob>;
  /** Pobiera mały plik z serwera na iMacu i zwraca kod HTTP. */
  sprawdzSerwer(): Promise<{ kod: number; adres: string }>;
  zegar(): number;
  teraz(): Date;
  /** Inny przy każdym otwarciu panelu. */
  uruchomienie: string;
}

export interface Proba {
  id: string;
  nazwa: string;
  opis: string;
  /** Najniższy zestaw WordApi, którego próba potrzebuje. */
  wordApi?: string;
  /** Zamiennik z ADR-005; bez niego decyduje właściciel. */
  zamiennik?: string;
  /** Pytanie do osoby testującej, gdy skutku nie da się sprawdzić z kodu. */
  pytanie?: string;
  /** Prośba o powtórzenie, gdy odpowiedź „Nie” unieważnia próbę, zamiast oznaczać brak skutku. */
  gdyNie?: string;
  /** Tekst to szczegóły; `czekaj` oznacza, że próba wymaga jeszcze jednego uruchomienia. */
  uruchom(o: Otoczenie): Promise<string | Oczekiwanie>;
}

/** Błąd, który potwierdza dopiero odpowiedź „Tak” na pytanie. */
export interface Porazka {
  pytanie: string;
  kod: string;
  szczegoly: string;
}

export interface Oczekiwanie {
  czekaj: string;
  porazka?: Porazka;
}

export const BRAK_ZAMIENNIKA = 'brak w ADR-005, decyduje właściciel';
export const ZAPIS = ' [Zapis próbny Redacty: podmiot przetwarzający zgłasza naruszenie w ciągu 24 godzin.]';
export const KOMENTARZ = 'Komentarz próbny Redacty';
const LIMIT_MS = 120_000;

interface Znacznik {
  uruchomienie: string;
  zapisano: string;
}

const PRZEBIEGI_ZAMIANY = 3;
const ODCZYTY_PO_ZAMIANIE = 3;
const PRZERWA_MS = 500;

/**
 * Zamienia etykiety na dane i sprawdza skutek w tekście (#86). Word mógł pominąć zamianę albo oddać tekst sprzed niej,
 * dlatego najpierw czyta tekst ponownie, a dopiero potem powtarza zamianę tego, co zostało.
 */
async function przywrocEtykiety(word: DokumentWorda, klucz: typeof ETYKIETY) {
  const miejsca = klucz.map(() => 0);
  for (let przebieg = 1; ; przebieg++) {
    const { znalezione, tryb } = await word.zamien(klucz.map(([dana, etykieta]) => [etykieta, dana]));
    znalezione.forEach((n, i) => (miejsca[i] = Math.max(miejsca[i]!, n)));
    let pozostale: number[] = [];
    for (let odczyt = 1; odczyt <= ODCZYTY_PO_ZAMIANIE; odczyt++) {
      if (odczyt > 1) await new Promise((ok) => setTimeout(ok, PRZERWA_MS));
      const tekst = (await word.czytajAkapity()).join('\n');
      pozostale = klucz.map(([, etykieta]) => tekst.split(etykieta).length - 1);
      if (pozostale.every((n) => n === 0)) break;
    }
    // Przy śledzeniu zmian usunięta etykieta może być nadal w tekście, a druga zamiana wstawiłaby dane podwójnie.
    const koniec = pozostale.every((n) => n === 0) || przebieg === PRZEBIEGI_ZAMIANY || tryb !== 'Off';
    if (koniec) return { miejsca, pozostale, przebiegi: przebieg, tryb };
  }
}

export const proby: [Proba, ...Proba[]] = [
  {
    id: 'polaczenie',
    nazwa: 'Połączenie z iMakiem',
    opis: 'Sprawdza, czy Word dopuszcza połączenie panelu z serwerem na iMacu.',
    async uruchom({ sprawdzSerwer }) {
      const { kod, adres } = await sprawdzSerwer();
      if (kod !== 200) throw new BladWorda(`HTTP_${kod}`, 'Serwer na iMacu odpowiedział błędem.');
      return adres;
    },
  },
  {
    id: 'odczyt',
    nazwa: 'Odczyt dokumentu',
    opis: 'Czyta całą umowę, mierzy czas i wymienia części, których tekst nie obejmuje.',
    wordApi: '1.1',
    async uruchom({ word, zegar }) {
      const start = zegar();
      const akapity = await word.czytajAkapity();
      const poTekscie = zegar();
      const pakiet = await word.pobierzPakiet();
      const { tabele, pominiete } = opiszPakiet(pakiet);
      const koniec = zegar();
      const s = (ms: number) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
      const znaki = akapity.reduce((n, a) => n + a.length, 0);
      const lista = pominiete.map((p) => `${p.nazwa} (${p.liczba})`).join(', ') || 'brak';
      return (
        `czas: ${s(koniec - start)} (tekst ${s(poTekscie - start)}, plik ${s(koniec - poTekscie)}); ` +
        `akapity: ${akapity.length}, znaki: ${znaki}, tabele: ${tabele}; pominięte: ${lista}`
      );
    },
  },
  {
    id: 'przejscie',
    nazwa: 'Przejście do miejsca w tekście',
    opis: 'Przewiń umowę na koniec i uruchom próbę.',
    wordApi: '1.1',
    pytanie: `Czy Word przeszedł do słów „${KOTWICA}” na pierwszej stronie i je zaznaczył?`,
    async uruchom({ word }) {
      await word.przejdzDo(KOTWICA);
      return 'przejście wykonane';
    },
  },
  {
    id: 'podkreslenie',
    nazwa: 'Podkreślenie',
    opis: 'Podkreśla słowa w dokumencie, bez zmiany formatowania.',
    wordApi: '1.7',
    zamiennik: 'przejście do miejsca w tekście',
    pytanie: `Czy słowa „${KOTWICA}” są podkreślone?`,
    async uruchom({ word }) {
      await word.podkresl(KOTWICA);
      return 'podkreślenie dodane';
    },
  },
  {
    id: 'wstawienie',
    nazwa: 'Wstawienie śledzonej zmiany',
    opis: 'Wstawia próbny zapis na pierwszej stronie.',
    wordApi: '1.6',
    pytanie: 'Czy na pierwszej stronie jest „Zapis próbny Redacty” oznaczony jako śledzona zmiana?',
    async uruchom({ word }) {
      await word.wstawZapis(ZAPIS, KOTWICA);
      return 'zapis wstawiony, tryb śledzenia przywrócony';
    },
  },
  {
    id: 'cofniecie',
    nazwa: 'Cofnięcie śledzonej zmiany',
    opis: 'Usuwa tylko próbny zapis. Najpierw uruchom wstawienie.',
    wordApi: '1.6',
    pytanie: 'Czy próbny zapis zniknął, a wcześniejsza zmiana „termin wynosi 30 dni” została?',
    async uruchom({ word }) {
      await word.cofnijZapis(ZAPIS);
      return 'zapis cofnięty';
    },
  },
  {
    id: 'komentarz',
    nazwa: 'Dodanie komentarza',
    opis: 'Dodaje komentarz na pierwszej stronie.',
    wordApi: '1.4',
    pytanie: `Czy przy słowach „${KOTWICA}” jest „${KOMENTARZ}”?`,
    async uruchom({ word }) {
      await word.dodajKomentarz(KOMENTARZ, KOTWICA);
      return 'komentarz dodany';
    },
  },
  {
    id: 'usuniecie-komentarza',
    nazwa: 'Cofnięcie komentarza',
    opis: 'Usuwa tylko próbny komentarz. Najpierw uruchom dodanie komentarza.',
    wordApi: '1.4',
    pytanie: 'Czy próbny komentarz zniknął, a przykładowe komentarze w dalszej części zostały?',
    async uruchom({ word }) {
      await word.usunKomentarz(KOMENTARZ);
      return 'komentarz usunięty';
    },
  },
  {
    id: 'pdf',
    nazwa: 'Pobranie pliku PDF z panelu',
    opis: 'Tworzy PDF w panelu i zapisuje go na komputerze jako redacta-proba.pdf.',
    pytanie: 'Czy plik redacta-proba.pdf jest na komputerze, otwiera się i ma polskie znaki ąćęłńóśźż?',
    async uruchom({ utworzPdf, pobierzPlik }) {
      const pdf = await utworzPdf();
      pobierzPlik(pdf, 'redacta-proba.pdf');
      return `PDF utworzony, ${Math.ceil(pdf.size / 1024)} KB`;
    },
  },
  {
    id: 'kopia',
    nazwa: 'Kopia dokumentu z etykietami',
    opis: 'Otwiera kopię umowy, w której fikcyjne dane zastępują etykiety, np. [OSOBA_1]. Oryginał się nie zmienia.',
    wordApi: '1.3',
    pytanie: 'Czy otworzył się nowy dokument z etykietami zamiast nazwisk, a oryginał jest bez zmian?',
    async uruchom({ word, pamiec }) {
      const kopia = zamienWPakiecie(await word.pobierzPakiet(), ETYKIETY);
      pamiec.zapisz('etykiety', ETYKIETY);
      await word.otworzKopie(kopia);
      return 'kopia otwarta, klucz etykiet zapisany w panelu';
    },
  },
  {
    id: 'przywrocenie',
    nazwa: 'Przywrócenie danych w kopii',
    opis: 'Uruchom w panelu otwartym w kopii z etykietami, a nie w oryginale.',
    wordApi: '1.1',
    pytanie: 'Czy w kopii zamiast etykiet znów są nazwiska?',
    async uruchom({ word, pamiec }) {
      const klucz = pamiec.czytaj<typeof ETYKIETY>('etykiety');
      if (!klucz) throw new BladWorda('brak_klucza', 'Panel nie widzi klucza etykiet. Najpierw utwórz kopię.');
      const { miejsca, pozostale, przebiegi, tryb } = await przywrocEtykiety(word, klucz);
      const zostalo = klucz.flatMap(([, etykieta], i) =>
        pozostale[i]! > 0
          ? [`${etykieta}: miejsca znalezione: ${miejsca[i]}, zamienione: ${Math.max(0, miejsca[i]! - pozostale[i]!)}.`]
          : [],
      );
      if (zostalo.length > 0) {
        throw new BladWorda(
          'etykiety_pozostaly',
          `Liczba nieprzywróconych etykiet: ${zostalo.length}.`,
          `${zostalo.join(' ')} Przebiegi zamiany: ${przebiegi}. Tryb śledzenia: ${tryb}.`,
        );
      }
      const liczba = miejsca.reduce((a, b) => a + b, 0);
      if (liczba === 0) throw new BladWorda('brak_etykiet', 'W tym dokumencie nie ma etykiet. Otwórz panel w kopii.');
      return `przywrócone miejsca: ${liczba}`;
    },
  },
  {
    id: 'sesja',
    nazwa: 'Sesja po ponownym uruchomieniu',
    opis: 'Uruchom, zamknij całego Worda (w przeglądarce: całą przeglądarkę), otwórz panel ponownie i uruchom jeszcze raz.',
    pytanie: 'Czy między dwoma uruchomieniami tej próby cały Word albo cała przeglądarka były zamknięte?',
    gdyNie: 'Próba nieważna. Zamknij całego Worda albo całą przeglądarkę, otwórz panel i uruchom tę próbę jeszcze raz.',
    async uruchom({ pamiec, uruchomienie, teraz }) {
      const znacznik = pamiec.czytaj<Znacznik>('sesja');
      if (!znacznik || znacznik.uruchomienie === uruchomienie) {
        pamiec.zapisz('sesja', { uruchomienie, zapisano: teraz().toISOString() } satisfies Znacznik);
        return {
          czekaj: 'Znacznik zapisany. Zamknij Worda, otwórz go ponownie i uruchom tę próbę jeszcze raz.',
          // Bez znacznika to albo pierwsze uruchomienie, albo Word zgubił pamięć panelu. Rozstrzyga człowiek.
          porazka: znacznik
            ? undefined
            : {
                pytanie: 'Czy to już drugie uruchomienie tej próby, po zamknięciu całego Worda albo całej przeglądarki?',
                kod: 'sesja_utracona',
                szczegoly: 'po ponownym uruchomieniu panel nie pamięta poprzedniego zapisu',
              },
        };
      }
      return `panel pamięta zapis z ${znacznik.zapisano}`;
    },
  },
];

function zLimitem<T>(praca: Promise<T>, limit: number): Promise<T> {
  let budzik: ReturnType<typeof setTimeout>;
  const koniec = new Promise<never>((_, blad) => {
    budzik = setTimeout(() => blad(new BladWorda('limit_czasu', 'Word nie odpowiedział na czas.')), limit);
  });
  return Promise.race([praca, koniec]).finally(() => clearTimeout(budzik));
}

/** Uruchamia próbę. Nigdy nie rzuca wyjątku: każdy błąd jest wynikiem z kodem. */
export async function wykonaj(proba: Proba, o: Otoczenie, limit = LIMIT_MS): Promise<Wynik & Partial<Oczekiwanie>> {
  try {
    if (proba.wordApi && !(await o.word.srodowisko()).wWordzie) {
      throw new BladWorda('poza_wordem', 'Panel nie jest otwarty w Wordzie.');
    }
    if (proba.wordApi && !o.word.obsluguje(proba.wordApi)) {
      throw new BladWorda(`brak_WordApi_${proba.wordApi}`, `Ten Word nie ma zestawu WordApi ${proba.wordApi}.`);
    }
    const wynik = await zLimitem(proba.uruchom(o), limit);
    if (typeof wynik !== 'string') return { stan: 'niesprawdzone', ...wynik };
    return { stan: proba.pytanie ? 'potwierdz' : 'dziala', szczegoly: wynik };
  } catch (blad) {
    const dane = blad instanceof BladWorda && blad.szczegoly ? ` ${blad.szczegoly}` : '';
    return { stan: 'blad', kod: kodBledu(blad), szczegoly: blad instanceof Error ? blad.message + dane : '' };
  }
}

/** Odpowiedź osoby testującej na pytanie o widoczny skutek. */
export function potwierdz(wynik: Wynik, tak: boolean, gdyNie?: string): Wynik & Partial<Oczekiwanie> {
  if (wynik.stan !== 'potwierdz') return wynik;
  if (tak) return { stan: 'dziala', szczegoly: wynik.szczegoly };
  if (gdyNie) return { stan: 'niesprawdzone', czekaj: gdyNie };
  return { stan: 'blad', kod: 'brak_skutku', szczegoly: 'Word nie zgłosił błędu, ale osoba testująca nie widzi skutku.' };
}

export function zapiszPorazke({ kod, szczegoly }: Porazka): Wynik {
  return { stan: 'blad', kod, szczegoly };
}
