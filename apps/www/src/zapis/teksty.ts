/** Zapis na listę oczekujących (W-24): teksty z karty i z plansz www-*.png oraz konto-KontoWDemo.png. */
import type { MiejsceUzycia } from '@redacta/kontrakt';

const NAPISZEMY = 'Napiszemy, gdy pierwsza wersja będzie gotowa. Zapis do niczego nie zobowiązuje.';

/** Zdanie obok formularza na każdej z sześciu stron. */
export const ZDANIA: Record<string, string> = {
  '/': 'Napiszemy do Ciebie, gdy pierwsza wersja Redacty będzie gotowa. Zapis do niczego nie zobowiązuje.',
  '/umowa-powierzenia-rodo': `Redacta rozpozna umowę powierzenia, przejdzie przez wymagane zapisy i podpowie, co wpisać. ${NAPISZEMY}`,
  '/sprawdzenie-dokumentu-rodo-ai-act': `Redacta zrobi taki przegląd w Wordzie i poda przepis przy każdej uwadze. ${NAPISZEMY}`,
  '/anonimizacja-dokumentow-bip': `Redacta przygotuje w Wordzie kopię dokumentu bez wskazanych danych osób i firm. ${NAPISZEMY}`,
  '/klauzula-informacyjna-rodo': `Redacta porówna Twoją klauzulę z art. 13 i 14 RODO i pokaże, co uzupełnić. ${NAPISZEMY}`,
  '/polityka-korzystania-z-ai': `Redacta przejrzy Twoją politykę, a po sześciu krótkich pytaniach pokaże ryzyka i decyzje do podjęcia. ${NAPISZEMY}`,
};

export const TEKSTY_ZAPISU = {
  tytul: 'Zapisz się na listę oczekujących',
  /** Przycisk w menu. */
  menu: 'Zapisz się',
  stopka: 'Lista oczekujących',
  pytanie: 'Masz pytanie?',
  email: 'E-mail',
  organizacja: 'Organizacja (opcjonalnie)',
  miejsce: 'Gdzie użyjesz Redacty?',
  wybierz: 'Wybierz',
  miejsca: {
    urzad: 'W urzędzie lub samorządzie',
    firma: 'W firmie',
    iod: 'Jako inspektor ochrony danych',
    samodzielnie: 'Pracuję samodzielnie',
  } satisfies Record<MiejsceUzycia, string>,
  prezentacja: 'Chcę też zobaczyć prezentację na przykładowym dokumencie',
  /** Zmiana tego tekstu wymaga nowej WERSJA_ZGODY w supabase/functions/api/trasy/zapisy.ts. */
  zgoda:
    'Zapisując się, zgadzasz się na e-mail o starcie Redacty. Zgodę możesz wycofać w każdej chwili. Administratorem danych jest ISKT.',
  informacja: 'Informacja o przetwarzaniu danych',
  wyslij: 'Zapisz się na listę',
  bezSkryptu: 'Zapis na listę wymaga JavaScriptu. Włącz go w przeglądarce i odśwież stronę.',
} as const;

export const KOMUNIKATY_ZAPISU = {
  wTrakcie: 'Zapisujemy…',
  sprawdzPoczte: 'Sprawdź pocztę i potwierdź zapis. Link działa 7 dni.',
  naLiscie: 'Jesteś na liście. Napiszemy, gdy Redacta będzie gotowa.',
  email: 'Wpisz poprawny e-mail.',
  miejsce: 'Wybierz, gdzie użyjesz Redacty.',
  organizacja: 'Nazwa organizacji może mieć najwyżej 200 znaków.',
  link: 'Link wygasł. Zapisz się jeszcze raz.',
  awaria: 'Nie udało się zapisać. Wpisane dane zostały. Spróbuj ponownie za chwilę.',
  limit: 'Za dużo prób. Spróbuj ponownie za 15 minut.',
  /** Strony z linków i konto, na których nie ma wpisanych danych. */
  polaczenie: 'Nie udało się połączyć z serwisem. Spróbuj ponownie za chwilę.',
} as const;

/** Strony otwierane z linków w wiadomościach. */
export const TEKSTY_LINKOW = {
  potwierdz: {
    tytul: 'Potwierdź zapis',
    wstep: 'Wybierz „Potwierdź zapis”, a napiszemy, gdy Redacta będzie gotowa.',
    opis: 'To nie Ty podajesz ten adres? Zamknij stronę. Bez potwierdzenia usuniemy go po 7 dniach.',
    wyslij: 'Potwierdź zapis',
    wTrakcie: KOMUNIKATY_ZAPISU.wTrakcie,
    gotowe: KOMUNIKATY_ZAPISU.naLiscie,
  },
  wypisz: {
    tytul: 'Wypisz się z listy',
    wstep: 'Po wypisaniu usuniemy Twój e-mail i nazwę organizacji z listy oczekujących.',
    opis: 'Konto w Redakcie, jeśli je masz, zostanie bez zmian.',
    wyslij: 'Wypisz się',
    wTrakcie: 'Wypisujemy…',
    gotowe: 'Nie ma Cię już na liście. Usunęliśmy Twoje dane.',
  },
  ponownie: 'Przejdź do formularza zapisu',
} as const;

/** Strona /konto. */
export const ZAPIS_NA_KONCIE = {
  powiadom: 'Powiadom mnie',
  napiszemy: (email: string) => `Napiszemy na ${email}`,
  wypisz: 'Wypisz mnie',
  wypisujemy: 'Wypisujemy…',
  wypisany: 'Nie ma Cię już na liście oczekujących.',
  poUsunieciu: 'Zapis na listę oczekujących zostanie także po usunięciu konta.',
  wypiszTez: 'Wypisz mnie też z listy oczekujących',
} as const;
