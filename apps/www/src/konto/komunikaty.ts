/** Teksty serwisu. Komunikaty z karty W-02; „złe dane logowania” i „dostęp wstrzymany” z karty W-03. */
export const KOMUNIKATY = {
  dane: 'Wpisz imię i nazwisko, poprawny e-mail i hasło.',
  hasloZaKrotkie: 'Hasło musi mieć co najmniej 12 znaków.',
  hasloZaDlugie: 'Hasło jest za długie. Może mieć najwyżej 72 znaki, a polskie litery liczą się podwójnie.',
  regulamin: 'Zaakceptuj regulamin, aby założyć konto.',
  kod: 'Kod jest nieprawidłowy albo wygasł. Sprawdź go lub wyślij nowy.',
  logowanie: 'Wpisz poprawny e-mail i hasło.',
  zleDane: 'E-mail lub hasło są nieprawidłowe.',
  email: 'Wpisz poprawny e-mail.',
  link: 'Link wygasł albo był już użyty. Wyślij nowy link.',
  awaria: 'Nie udało się połączyć z serwisem. Wpisane dane zostały. Spróbuj ponownie za chwilę.',
  limit: 'Za dużo prób. Spróbuj ponownie za 15 minut.',
  wczytanie: 'Nie udało się wczytać danych konta. Spróbuj ponownie.',
  administrator: 'Ostatniego administratora ISKT nie można usunąć.',
} as const;

const WEDLUG_KODU: Record<string, string> = {
  niepoprawne_dane: KOMUNIKATY.dane,
  haslo_za_krotkie: KOMUNIKATY.hasloZaKrotkie,
  haslo_za_dlugie: KOMUNIKATY.hasloZaDlugie,
  regulamin: KOMUNIKATY.regulamin,
  bledny_kod: KOMUNIKATY.kod,
  zle_dane: KOMUNIKATY.zleDane,
  link_wygasl: KOMUNIKATY.link,
  za_duzo_prob: KOMUNIKATY.limit,
  ostatni_administrator: KOMUNIKATY.administrator,
};

/** Kod spoza listy, brak połączenia i 5xx to dla użytkownika ta sama awaria. */
export const komunikatBledu = ({ kod }: { kod: string }): string => WEDLUG_KODU[kod] ?? KOMUNIKATY.awaria;

/** Wybór dostępu: komunikaty z karty W-22. */
export const KOMUNIKATY_DOSTEPU = {
  zgody: 'Zaznacz wszystkie zgody, aby włączyć demo.',
  organizacja: 'Wpisz nazwę organizacji.',
  rodzaj: 'Wybierz rodzaj organizacji.',
  nip: 'NIP ma 10 cyfr. Sprawdź numer.',
  imieNazwisko: 'Na koncie brakuje imienia i nazwiska. Napisz do ISKT.',
  awaria: 'Nie udało się połączyć z serwisem. Spróbuj ponownie za chwilę.',
  wlaczanie: 'Włączamy demo…',
  wysylanie: 'Wysyłamy prośbę…',
} as const;

const PO_PROSBIE = 'ISKT potwierdzi prośbę z Twoją organizacją i wyśle Ci wiadomość.';

/** Ekrany wyboru dostępu (wyglad-v10/konto-KontoWybor.png i konto-KontoTrybDemo.png, bez anonimizacji). */
export const TEKSTY_DOSTEPU = {
  wybor: {
    tytul: 'Jak chcesz korzystać z Redacty?',
    wstep: 'E-mail jest potwierdzony. Wybierz, skąd masz mieć dostęp.',
    opis:
      'Nie wiesz, czy organizacja ma licencję? Zapytaj osobę, która zajmuje się ochroną danych. Jeśli ma, tryb demo nie będzie potrzebny.',
    organizacja: { tytul: 'Przez organizację', opis: 'Urząd lub firma ma licencję i przypisuje mi dostęp.' },
    demo: { tytul: 'Dla siebie', opis: 'Pracuję samodzielnie i chcę wypróbować Redactę w trybie demo.' },
    konto: 'Przejdź do konta',
  },
  demo: {
    tytul: 'Wypróbuj Redactę w trybie demo',
    wstep: 'Nie prosimy o kartę ani dane do faktury.',
    opis:
      'W demo masz 5 sprawdzeń dokumentów. Sprawdzaj tylko dokumenty fikcyjne. Demo nie zmienia się samo w płatny plan.',
    zgody: {
      praca_zawodowa: 'Będę używać Redacty do pracy zawodowej',
      regulamin_demo: 'Akceptuję regulamin trybu demo',
      dokumenty_fikcyjne: 'Będę sprawdzać tylko dokumenty fikcyjne',
    },
    regulamin: 'przeczytaj regulamin w nowej karcie',
    wyslij: 'Włącz tryb demo',
    instalacja: 'Wtyczki nie ma jeszcze w Wordzie? Zainstaluj ją',
  },
  organizacja: {
    tytul: 'Poproś o dostęp',
    wstep: 'Podaj organizację, która ma licencję na Redactę.',
    opis: PO_PROSBIE,
    nazwa: 'Nazwa organizacji',
    rodzaj: 'Rodzaj organizacji',
    rodzaje: { samorzad: 'Samorząd', firma: 'Firma' },
    wybierz: 'Wybierz',
    nip: 'NIP (nieobowiązkowo)',
    nipOpis: '10 cyfr.',
    wyslij: 'Wyślij prośbę',
    demo: 'Wypróbuj tryb demo',
  },
} as const;

/** Strona /konto. */
export const TEKSTY_KONTA = {
  tytul: 'Twoje konto',
  tytulCzeka: 'Konto czeka na dostęp',
  wczytywanie: 'Wczytujemy dane konta…',
  ponow: 'Spróbuj ponownie',
  opis: {
    dostep: 'Masz dostęp do Redacty w Wordzie.',
    demo: 'Tryb demo jest włączony.',
    brak: 'E-mail jest potwierdzony. Twoje konto nie jest jeszcze przypisane do licencji organizacji.',
    prosba: PO_PROSBIE,
    odrzucona: 'Nie potwierdziliśmy dostępu przez organizację.',
    // E-004: założenie orkiestratora, właściciel potwierdzi treść.
    demoWykorzystane:
      'Tryb demo był już włączony na koncie z tym adresem e-mail. Możesz poprosić o dostęp przez organizację.',
  },
  wiersze: {
    imie: 'Imię i nazwisko', email: 'E-mail', organizacja: 'Organizacja', dostep: 'Dostęp', sprawdzenia: 'Sprawdzenia',
  },
  dostep: {
    aktywny: 'Aktywny', pokazowy: 'Pokazowy', demo: 'Tryb demo', wygasla: 'Licencja wygasła', wstrzymany: 'Wstrzymany', brak: 'Brak',
  },
  wykorzystano: (ile: number, limit: number) => `Wykorzystano ${ile} z ${limit}`,
  wstrzymany: 'Dostęp do Redacty jest wstrzymany. Skontaktuj się z ISKT.',
  popros: 'Poproś o dostęp',
  poproszono: 'Otworzyliśmy nową wiadomość w Twojej poczcie.',
  wyprobujDemo: 'Wypróbuj tryb demo',
  haslo: 'Zmień hasło',
  usun: 'Usuń konto',
  usunOstrzezenie: 'Stracisz dostęp do Redacty w Wordzie. Dokumenty i zapisane raporty zostaną na Twoim komputerze.',
  usunNaStale: 'Usuń konto na stałe',
  zostaw: 'Zostaw konto',
  instalacja: 'Jak zainstalować Redactę w Wordzie',
  wWordzie: {
    tytul: 'Otwórz Redactę w Wordzie',
    kroki: [
      'Otwórz dokument w Wordzie.',
      'Na wstążce wybierz kartę „Redacta”, a potem „Sprawdź zgodność”.',
      'Zaloguj się tym samym e-mailem i hasłem.',
    ],
    pomoc: 'Nie widzisz karty „Redacta”? Poproś informatyka w swojej organizacji o udostępnienie wtyczki.',
  },
  jakDostac: {
    tytul: 'Jak dostać dostęp',
    kroki: [
      'Wyślij prośbę do ISKT.',
      'Potwierdzimy ją z osobą, która w Twojej organizacji odpowiada za Redactę.',
      'Gdy przypiszemy Twój adres do licencji, wyślemy Ci wiadomość.',
    ],
    brakRedacty: 'Twoja organizacja nie ma jeszcze Redacty?',
    prezentacja: 'Umów prezentację',
  },
  poDemo: {
    tytul: 'Co po zakończeniu demo?',
    opis: 'Dostęp dla osób pracujących samodzielnie jest w przygotowaniu. Możemy dać Ci znać, gdy będzie gotowy.',
  },
  wiadomosc: {
    dostep: 'Prośba o dostęp do Redacty',
    tresc: (email: string) => `Proszę o dostęp do Redacty dla konta ${email}.`,
    prezentacja: 'Prezentacja Redacty',
  },
} as const;

const OD_PRAWNIKA = 'Treść przygotuje prawnik.';

/** Dokumenty w wersji roboczej. Zmiana regulaminu to nowa WERSJA_REGULAMINU i WERSJA_ZGOD w API. */
export const REGULAMIN = {
  tytul: 'Regulamin',
  wstep: 'Treść regulaminu jest w przygotowaniu. To jest spis jego punktów.',
  punkty: [
    { id: 'serwis', tytul: 'Kto prowadzi serwis', tresc: OD_PRAWNIKA },
    { id: 'konto', tytul: 'Zakładanie i usuwanie konta', tresc: OD_PRAWNIKA },
    {
      id: 'demo',
      tytul: 'Tryb demo',
      tresc: `Demo to 5 sprawdzeń na jednym koncie, bez daty końca. Działa tylko na dokumentach fikcyjnych i nie zmienia się samo w płatny plan. Po usunięciu konta ten sam adres nie dostaje nowego demo przez 12 miesięcy. ${OD_PRAWNIKA}`,
    },
    {
      id: 'dokumenty',
      tytul: 'Sprawdzanie dokumentów',
      tresc: `Ta wersja Redacty służy do pokazów, dlatego sprawdzaj w niej tylko dokumenty fikcyjne. ${OD_PRAWNIKA}`,
    },
    { id: 'odpowiedzialnosc', tytul: 'Odpowiedzialność', tresc: OD_PRAWNIKA },
    { id: 'reklamacje', tytul: 'Reklamacje i kontakt', tresc: OD_PRAWNIKA },
  ],
};

export const INFORMACJA_O_DANYCH = {
  tytul: 'Informacja o przetwarzaniu danych',
  wstep: 'Co dzieje się z danymi Twojego konta i zapisu na listę oczekujących. Tekst do sprawdzenia przez prawnika.',
  punkty: [
    { id: 'administrator', tytul: 'Administrator', tresc: 'Administratorem danych konta i listy oczekujących jest ISKT.' },
    {
      id: 'dane',
      tytul: 'Jakie dane konta przetwarzamy',
      tresc:
        'Imię i nazwisko, e-mail, przypisanie do organizacji oraz to, kto i kiedy sprawdzał dokument, według której listy i z jakim wynikiem. W prośbie o dostęp także nazwa, rodzaj i NIP organizacji, a przy włączeniu demo Twoje zgody. Hasła nie znamy, bo przechowujemy tylko jego skrót.',
    },
    {
      id: 'lista-oczekujacych',
      tytul: 'Lista oczekujących',
      tresc:
        'E-mail, organizacja (jeśli ją podasz), miejsce, w którym użyjesz Redacty, prośba o prezentację, strona zapisu oraz wersja i czas zgody. Używamy ich tylko do wiadomości o starcie Redacty i prezentacji. Zapis bez potwierdzenia usuwamy po 7 dniach, potwierdzony po 12 miesiącach, a gdy się wypiszesz, od razu. Usunięcie konta nie usuwa zapisu: wypisz się na koncie albo linkiem z wiadomości.',
    },
    { id: 'czego-nie', tytul: 'Czego nie zapisujemy', tresc: 'Treści dokumentów i nazw plików.' },
    { id: 'cel', tytul: 'Cel i podstawa prawna', tresc: OD_PRAWNIKA },
    {
      id: 'odbiorcy',
      tytul: 'Odbiorcy i czas przechowywania',
      tresc: `Prośbę o dostęp przechowujemy 90 dni. Po usunięciu konta z demo przez 12 miesięcy zostaje tylko skrót adresu zabezpieczony tajnym kluczem, żeby nie włączyć demo drugi raz. ${OD_PRAWNIKA}`,
    },
    {
      id: 'prawa',
      tytul: 'Twoje prawa',
      tresc:
        'Dostęp do danych, sprostowanie, usunięcie, ograniczenie przetwarzania i skarga do Prezesa UODO. Pełną treść przygotuje prawnik.',
    },
  ],
};
