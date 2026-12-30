import type { PostepDemo } from '@redacta/kontrakt';

/** Treść ekranów logowania i dostępu z kart W-03 i W-04. */
export const TEKSTY = {
  doTresci: 'Przejdź do treści',
  powrot: 'Wróć',
  dane: 'Wpisz poprawny e-mail i hasło.',
  zleDane: 'E-mail lub hasło są nieprawidłowe.',
  /** Odpowiedź właściciela na E-002. */
  niepotwierdzony: 'Najpierw potwierdź e-mail w serwisie Redacta.',
  kod: 'Kod jest nieprawidłowy albo wygasł. Sprawdź go lub wyślij nowy.',
  polaczenie: 'Nie możemy połączyć się z Redactą. Sprawdź internet i spróbuj ponownie.',
  limit: 'Za dużo prób. Spróbuj ponownie za 15 minut.',
  brakPolaczenia: 'Brak połączenia',
  /** Karta W-20. Tylko gdy wiadomo, że to komputer nie ma sieci, a nie serwer nie odpowiada. */
  brakInternetu: 'Brak połączenia z internetem',
  sprawdzanie: 'Sprawdzamy dostęp…',
  bezPolaczenia: 'Nie udało się sprawdzić dostępu. Braki nadal możesz sprawdzać. Spróbuj ponownie.',
  wstrzymany: 'Dostęp do Redacty jest wstrzymany. Skontaktuj się z ISKT.',
  staryWord:
    'Ta wersja Worda nie obsługuje Redacty. Potrzebny jest Microsoft 365 od wersji 2308, Word na Maca od 16.76, Office 2024 albo Word w przeglądarce.',
  pokaz: 'Dostęp pokazowy. Używaj tylko dokumentów fikcyjnych.',
  /** Karta W-22/R4: panel stale o tym przypomina. */
  demo: 'Tryb demo. Używaj tylko dokumentów fikcyjnych.',
  /** W demo bez serwera nie ma sprawdzania, bo licznik prowadzi serwer. */
  bezPolaczeniaDemo: 'Nie udało się sprawdzić dostępu. Spróbuj ponownie.',
  ponow: 'Spróbuj ponownie',
  poczta: 'Otworzyliśmy nową wiadomość w Twojej poczcie.',
  sprawdzPonownie: 'Sprawdź ponownie',
  wyloguj: 'Wyloguj',
} as const;

/** Ekran „Konto czeka na dostęp” (karta W-03, `word-PanelCzeka.png`). */
export const TEKSTY_CZEKA = {
  tytul: 'Konto czeka na dostęp',
  opis: (email: string) => `Konto ${email} działa, ale nie jest jeszcze przypisane do licencji organizacji.`,
  coZrobic: 'Co zrobić',
  prosba:
    'Wyślij prośbę do ISKT. Dostęp nadamy po potwierdzeniu z osobą, która w Twojej organizacji odpowiada za Redactę. Potem wybierz „Sprawdź ponownie”.',
  samodzielnie: 'Pracujesz samodzielnie?',
  wlaczDemo: 'Włącz tryb demo w serwisie',
  bezZmian: 'Dostęp nie został jeszcze nadany.',
  popros: 'Poproś o dostęp',
  temat: 'Prośba o dostęp do Redacty',
  wiadomosc: (email: string) => `Proszę o dostęp do Redacty dla konta ${email}.`,
} as const;

/** Licznik demo, tak samo jak na koncie w serwisie. Liczby podaje serwer. */
export const wykorzystano = ({ wykorzystane, limit }: PostepDemo) => `Wykorzystano ${wykorzystane} z ${limit}`;

const DATA = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Data RRRR-MM-DD z serwera, np. „31 grudnia 2027”. */
export const data = (dzien: string) => DATA.format(new Date(`${dzien}T00:00:00Z`));

/** Gotowa wiadomość do ISKT. Sama prośba nie daje dostępu (W-03 R3). */
export const wiadomoscDoIskt = (temat: string, tresc: string) =>
  `mailto:${__ADRES_ISKT__}?subject=${encodeURIComponent(temat)}&body=${encodeURIComponent(tresc)}`;
