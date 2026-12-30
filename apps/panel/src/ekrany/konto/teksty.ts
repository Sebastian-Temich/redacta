import type { StanDostepu, ZmianaListy } from '@redacta/kontrakt';

/** Treść ekranu „Moje konto” z karty W-13, makiety `Konto.dc.html` i ścieżki użytkownika. */
export const TEKSTY_KONTA = {
  tytul: 'Moje konto',
  wTrakcie: 'Wczytujemy dane konta…',
  blad: 'Nie udało się wczytać danych konta. Spróbuj ponownie.',
  ponow: 'Spróbuj ponownie',
  zmiany: 'Zmiany w listach',
  bezZmian: 'Od Twojego ostatniego sprawdzenia listy się nie zmieniły.',
  licencja: 'Zmiana licencji lub osób',
  licencjaOpis: 'Napisz do ISKT, kogo dodać albo usunąć. Zmianę wprowadzimy po naszej stronie.',
  napisz: 'Napisz do ISKT',
  haslo: 'Zmień hasło',
  hasloOpis: 'W przeglądarce podajesz e-mail i dostajesz link do ustawienia nowego hasła. Potem logujesz się nim w Wordzie.',
  wyloguj: 'Wyloguj',
  wylogowujemy: 'Wylogowujemy…',
  zalogowano: 'Zalogowano jako',
  wiersze: {
    organizacja: 'Organizacja', jednostka: 'Jednostka', status: 'Status', waznaDo: 'Ważna do', sprawdzenia: 'Sprawdzenia',
  },
  /** Osoba w demo nie ma licencji organizacji. Treść taka jak na koncie w serwisie (W-22). */
  demo: 'Tryb demo',
  poDemo: 'Co po zakończeniu demo?',
  poDemoOpis: 'Dostęp dla osób pracujących samodzielnie jest w przygotowaniu.',
} as const;

export const STATUSY: Record<StanDostepu, string> = {
  probna: 'Pokazowa',
  aktywna: 'Aktywna',
  zalegla_platnosc: 'Zaległa płatność',
  wygasla: 'Wygasła',
  czeka: 'Czeka na dostęp',
};

const CHWILA = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Warsaw' });
/** Bez połączenia: kiedy serwer podał te dane. */
export const daneZ = (kiedy: number) => `Dane z ${CHWILA.format(new Date(kiedy))}`;

const W_MIESIACU = [
  'styczniu', 'lutym', 'marcu', 'kwietniu', 'maju', 'czerwcu', 'lipcu', 'sierpniu', 'wrześniu', 'październiku',
  'listopadzie', 'grudniu',
];
/** `miesiac`: RRRR-MM. */
export const sprawdzeniaW = (miesiac: string) => `Sprawdzenia w ${W_MIESIACU[Number(miesiac.slice(5)) - 1]}`;

const LICZBA = new Intl.PluralRules('pl');
export function zmianaListy({ nazwa, wersja, punkty }: ZmianaListy): string {
  const ile = {
    one: `zmienił się ${punkty} punkt`,
    few: `zmieniły się ${punkty} punkty`,
  }[LICZBA.select(punkty) as 'one' | 'few'] ?? `zmieniło się ${punkty} punktów`;
  return `W liście „${nazwa}” ${ile}. Sprawdź ponownie dokumenty z wersji ${wersja}.`;
}

export const wiadomosc = (organizacja: string | null, jednostka: string | null, email: string) => ({
  temat: 'Zmiana licencji lub osób w Redakcie',
  tresc: [organizacja && `Organizacja: ${organizacja}`, jednostka && `Jednostka: ${jednostka}`, `Konto: ${email}`, '', 'Proszę o zmianę: ']
    .filter((w) => w !== null)
    .join('\n'),
});
