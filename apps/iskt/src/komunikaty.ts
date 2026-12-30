import type {
  MiejsceUzycia, PewnoscRodzaju, PostepDemo, RodzajListy, RodzajPunktu, RolaIskt, RolaOsoby, StanLicencji, StanPunktu,
  StanWersji, Sygnal, TypKlienta, TypOrganizacji, Waga, WidocznoscPunktu,
} from '@redacta/kontrakt';
import { BladZadania } from './api.ts';

/** Treści z karty W-05 (stany ekranu i komunikaty pól). */
export const BLAD_ZAPISU = 'Nie udało się zapisać. Wpisane dane zostały. Spróbuj ponownie.';
export const BLAD_ODCZYTU = 'Nie udało się pobrać danych. Spróbuj ponownie.';
/** Awaria przy logowaniu i wylogowaniu, treść z karty W-02. */
export const BLAD_POLACZENIA =
  'Nie udało się połączyć z serwisem. Wpisane dane zostały. Spróbuj ponownie za chwilę.';
export const BRAK_UPRAWNIEN = 'Nie masz uprawnień do tej części panelu.';
export const ZAPISANO = 'Zapisano.';
export const SZKIC =
  'Zapisano jako szkic. Szkic nie daje dostępu. Uzupełnij datę końca i umowę powierzenia albo włącz dostęp pokazowy.';
export const ZAPROSZENIE_BLAD = 'Osoba jest na liście, ale zaproszenie nie wyszło. Wyślij je ponownie.';
export const zaproszenieWyslane = (email: string) => `Wysłaliśmy zaproszenie na ${email}.`;

/** Treść z karty W-19. */
export const NIEZNANY_PUNKT = 'W przeglądzie ogólnym nie ma już tego punktu. Wybierz inny.';

/** Kody odmów z API. */
const BLEDY: Record<string, string> = {
  nazwa: 'Wpisz nazwę organizacji.',
  nip: 'Ten NIP jest nieprawidłowy.',
  nip_istnieje: 'Organizacja z tym NIP już istnieje.',
  typ: 'Wybierz typ.',
  jednostka: 'Dodaj co najmniej jedną jednostkę.',
  jednostka_istnieje: 'Nazwa jednostki powtarza się w tej organizacji.',
  stanowiska: 'Wpisz liczbę stanowisk od 1 do 10000.',
  osob_wiecej_niz_stanowisk: 'Osób jest więcej niż stanowisk. Najpierw cofnij komuś dostęp.',
  kontakt: 'Sprawdź imiona, nazwiska i adresy e-mail kontaktów.',
  daty: 'Data końca musi być późniejsza.',
  pokaz_za_dlugi: 'Dostęp pokazowy może trwać najwyżej 30 dni.',
  brak_umowy: 'Zaznacz, że umowa jest podpisana.',
  umowa_z_przyszlosci: 'Data podpisania umowy nie może być z przyszłości.',
  listy: 'Wybierz co najmniej jedną listę.',
  powod: 'Wpisz powód.',
  imie_nazwisko: 'Wpisz imię i nazwisko.',
  email: 'Wpisz poprawny e-mail.',
  rola: 'Wybierz rolę.',
  osoba_istnieje: 'Ta osoba jest już na liście.',
  brak_stanowisk: 'Brak wolnych stanowisk. Cofnij komuś dostęp albo zwiększ licencję.',
  brak_roli: BRAK_UPRAWNIEN,
  brak_drugiego_skladnika: BRAK_UPRAWNIEN,
  ostatni_administrator: 'Ostatniego administratora nie można wyłączyć.',
  zle_dane: 'E-mail lub hasło są nieprawidłowe.',
  adres_niepotwierdzony: 'Ten adres nie jest jeszcze potwierdzony. Otwórz link z zaproszenia.',
  niepoprawne_dane: 'Wpisz poprawny e-mail i hasło.',
  bledny_kod: 'Kod jest nieprawidłowy albo wygasł. Wpisz nowy kod z aplikacji.',
  za_duzo_prob: 'Za dużo prób. Spróbuj ponownie za 15 minut.',
  regulacja: 'Podaj nazwę, numer i link do źródła.',
  przepis: 'Podaj oznaczenie, tekst i datę początku.',
  daty_nachodza: 'Daty tego przepisu nakładają się na inną wersję.',
  przepis_uzyty: 'Ten przepis jest w opublikowanej liście. Podaj datę końca i dodaj nową wersję przepisu.',
  nazwa_listy: 'Wpisz nazwę listy.',
  lista_istnieje: 'Lista o tej nazwie już istnieje.',
  przeglad_istnieje: 'Przegląd ogólny już istnieje. Utwórz jego nową wersję.',
  zastapiony_punkt: NIEZNANY_PUNKT,
  niepelny_punkt: 'Uzupełnij podstawę prawną i warunek spełnienia.',
  lista_bez_punktow: 'Dodaj co najmniej jeden punkt.',
  powod_zmiany: 'Wpisz powód zmiany.',
  wersja_niezmienna: 'Opublikowanej wersji nie można zmienić. Utwórz szkic następnej.',
  fikcyjna: 'Potwierdź, że dokument jest fikcyjny.',
  nazwa_umowy: 'Wpisz nazwę dokumentu.',
  tekst_umowy: 'Wklej tekst dokumentu, najwyżej 180 000 znaków.',
  oczekiwane: 'Wybierz oczekiwany wynik każdego punktu.',
  /** Kod formularza: API odpowiada na ten brak kodem `oczekiwane`. */
  wynik_albo_rodzaj: 'Wpisz oczekiwany wynik albo oczekiwany rodzaj.',
  brak_testow: 'Uruchom testy, aby odblokować zatwierdzenie.',
  wlasny_szkic: 'Ten szkic musi zatwierdzić inna osoba niż jego autor.',
  uzasadnienie: 'Wpisz uzasadnienie zatwierdzenia własnego szkicu.',
  data_publikacji: 'Data publikacji musi być późniejsza niż dzisiaj.',
  organizacja: 'Wybierz organizację albo wpisz dane nowej.',
  brak_list: 'Nie ma opublikowanej listy kontrolnej, więc nowa organizacja nic by nie dostała. Najpierw opublikuj listę.',
  zaplanowana_wersja: 'Inna wersja ma już późniejszą datę publikacji. Najpierw ją wycofaj.',
};

/** Dane zmieniły się od otwarcia strony: zapis jest odrzucony, a strona proponuje odświeżenie. */
const KONFLIKTY = [
  'konflikt_wersji', 'juz_zablokowana', 'nie_zablokowana', 'juz_cofnieta', 'nie_cofnieta', 'nie_zaproszona',
  'nie_znaleziono', 'szkic_istnieje', 'nie_opublikowana',
];
export const KONFLIKT = 'Ktoś inny zmienił te dane. Twoja zmiana nie jest zapisana. Odśwież i wprowadź ją ponownie.';

export interface TrescBledu {
  kod: string;
  tekst: string;
  /** Pokaż przycisk „Odśwież”. */
  odswiez: boolean;
}

export function trescBledu(blad: unknown, domyslna = BLAD_ZAPISU): TrescBledu {
  if (!(blad instanceof BladZadania)) return { kod: 'blad', tekst: domyslna, odswiez: false };
  const { kod, szczegoly } = blad;
  if (KONFLIKTY.includes(kod)) return { kod, tekst: KONFLIKT, odswiez: true };
  if (kod === 'operacja_uzyta') {
    return { kod, tekst: 'Ten formularz jest już zapisany, ale z inną treścią. Odśwież i sprawdź zapisane dane.', odswiez: true };
  }
  if (kod === 'osoba_w_innej_organizacji') {
    return { kod, tekst: `Ta osoba jest już na liście organizacji ${szczegoly}.`, odswiez: false };
  }
  return { kod, tekst: BLEDY[kod] ?? domyslna, odswiez: false };
}

export const STANY_LICENCJI: Record<StanLicencji, string> = {
  szkic: 'Szkic',
  probna: 'Próbna',
  aktywna: 'Aktywna',
  zalegla_platnosc: 'Zaległa płatność',
  wygasla: 'Wygasła',
  zablokowana: 'Zablokowana',
};
export const TYPY: Record<TypOrganizacji, string> = { samorzad: 'Samorząd', firma: 'Firma' };
/** Razem z klientem, który powstaje sam po włączeniu demo (W-23 R1, R8). */
export const TYPY_KLIENTOW: Record<TypKlienta, string> = { ...TYPY, osoba: 'Osoba indywidualna' };
export const ROLE_OSOB: Record<RolaOsoby, string> = { uzytkownik: 'Użytkownik', iod: 'IOD' };
export const ROLE_ISKT: Record<RolaIskt, string> = {
  administrator: 'Administrator',
  ekspert: 'Ekspert',
  zatwierdzajacy: 'Zatwierdzający',
};
export const STANY_WERSJI: Record<StanWersji, string> = {
  szkic: 'Szkic',
  opublikowana: 'Opublikowana',
  wycofana: 'Wycofana',
};
export const NAZWY_WAG: Record<Waga, string> = { krytyczny: 'Krytyczny', istotny: 'Istotny', zalecany: 'Zalecany' };
/** Wynik punktu w dokumencie testowym: lista szczegółowa i przegląd ogólny mają różne (W-19/R3). */
export type WynikPunktu = StanPunktu | WidocznoscPunktu;
export const WYNIKI_PUNKTU: Record<RodzajListy, readonly WynikPunktu[]> = {
  szczegolowa: ['jest', 'brak'],
  ogolna: ['pokazany', 'ukryty'],
};
export const STANY_PUNKTU: Record<WynikPunktu, string> = {
  jest: 'Zapis jest', brak: 'Brakuje zapisu', pokazany: 'Pokazany', ukryty: 'Ukryty',
};

/** Treści z karty W-06. */
export const BLAD_TESTOW = 'Nie udało się uruchomić testów. Szkic jest zapisany.';
export const BRAK_WERSJI = 'Żadna wersja tej listy nie obowiązuje, więc klienci nie widzą jej w Wordzie.';
/** Pierwszy błąd pola punktu listy. */
export const BLEDY_PUNKTU: Record<string, string> = {
  nazwa: 'Wpisz nazwę punktu.',
  pytanie: 'Wpisz pytanie kontrolne.',
  przepisy: 'Wybierz co najmniej jeden przepis.',
  podstawa: 'Uzupełnij podstawę prawną.',
  waga: 'Wybierz wagę.',
  frazy: 'Dodaj co najmniej jedną frazę.',
  warunek: 'Uzupełnij warunek spełnienia.',
  wzor: 'Zapis jest za długi.',
  rodzaj: 'Wybierz rodzaj punktu.',
  sygnal: 'Wybierz, kiedy pokazywać punkt.',
};
export const zlaFraza = (fraza: string) =>
  `Popraw frazę „${fraza}”: od 2 do 200 znaków, gwiazdka tylko na końcu słowa po co najmniej 3 literach.`;

/** Treści z karty W-19. */
export const RODZAJE_LIST: Record<RodzajListy, string> = { szczegolowa: 'Lista szczegółowa', ogolna: 'Przegląd ogólny' };
export const W_KAZDYM_DOKUMENCIE = 'w każdym dokumencie';
export const NAZWY_RODZAJOW: Record<RodzajPunktu, string> = { informacja: 'Informacja', sygnal: 'Zwróć uwagę' };
export const NAZWY_SYGNALOW: Record<Sygnal, string> = {
  zawsze: 'Zawsze', dane: 'Przy danych osobowych', przetwarzanie: 'Przy przetwarzaniu danych', ai: 'Przy AI',
};
export const NAZWY_PEWNOSCI: Record<PewnoscRodzaju, string> = {
  pewna: 'Rozpoznany na pewno', mozliwa: 'Możliwy', brak: 'Nierozpoznany',
};
export const BEZ_RODZAJU = 'Jeszcze niewpisany';
export const OPIS_RODZAJU_PUNKTU =
  '„Informację” pokazujemy, gdy jej nie znaleźliśmy. „Zwróć uwagę” pokazujemy, gdy znaleźliśmy frazę.';
export const BEZ_KRYTYCZNYCH = 'Przegląd ogólny nie ma punktów krytycznych.';
export const SYGNALY_LISTY = {
  tytul: 'Kiedy pokazywać punkty',
  opis: 'Po tych frazach Redacta poznaje, kiedy pokazać punkt. Każda fraza w osobnym wierszu. Gwiazdka na końcu słowa zastępuje dowolną końcówkę.',
  frazy: 'Frazy sygnału',
  minimum: 'Ile fraz włącza sygnał',
  opisMinimum: 'Liczą się różne frazy.',
  bladMinimum: 'Podaj liczbę od 1 do liczby fraz.',
};
export const ROZPOZNANIE = {
  tytul: 'Jak rozpoznać dokument',
  opis: 'Po tych frazach Redacta poznaje dokument i sama dołącza tę listę. Bez nich użytkownik wybiera listę ręcznie.',
  pusto: 'Bez tych fraz użytkownik musi wybrać listę ręcznie.',
  frazyTytulu: 'Frazy z tytułu',
  opisTytulu: 'Wystarczy jedna, aby lista dołączyła się sama.',
  brakTytulu: 'Dodaj frazę z tytułu albo usuń frazy z treści.',
  frazyTresci: 'Frazy z treści',
  opisTresci: 'Same frazy z treści tylko podpowiadają listę.',
  maloTresci: 'Dodaj co najmniej 3 frazy z treści albo usuń wszystkie.',
  zastapione: 'Zastąpione punkty przeglądu',
  opisZastapionych: 'Tych punktów przegląd ogólny już nie powtórzy.',
};
export const brakujeRodzaju = (n: number) =>
  `Uzupełnij oczekiwany rodzaj w ${n} ${n === 1 ? 'dokumencie testowym' : 'dokumentach testowych'}.`;
export const innyRodzaj = (n: number) =>
  `${liczba(n, 'dokument ma', 'dokumenty mają', 'dokumentów ma')} inny rodzaj niż oczekiwany. Popraw frazy z tytułu albo z treści.`;

/** Treści z karty W-21 i plansz panelu ISKT. */
export const DO_TRESCI = 'Przejdź do treści';
export const BEZ_DOKUMENTOW = 'Treści dokumentów klientów nie są tu dostępne.';
export const OPIS_PANELU = `Tu zarządzasz klientami, dostępem i listami kontrolnymi. ${BEZ_DOKUMENTOW}`;
export const POTWIERDZ_KODEM = 'Potwierdź, że to Ty';
export const ANULUJ = 'Anuluj';
export const WSZYSCY_KLIENCI = 'Wszyscy klienci';
export const KLIENCI = {
  szukaj: 'Szukaj klienta',
  typ: 'Typ klienta',
  stan: 'Stan licencji',
  wszystkie: 'Wszystkie',
  /** Stan działającej licencji osoby indywidualnej. */
  demo: 'Demo',
  brak: 'Nie ma jeszcze klientów. Dodaj pierwszą organizację.',
  brakPasujacych: 'Nie ma takiego klienta. Zmień nazwę albo stan licencji.',
  kolumny: ['Klient', 'Typ', 'Licencja', 'Ważna do', 'Stan', 'Osoby'],
};
export const postepDemo = ({ wykorzystane, limit }: PostepDemo) => `${wykorzystane} z ${limit} sprawdzeń`;
export const OSOBA_INDYWIDUALNA = {
  dziennik: 'Dziennik zmian tego klienta',
  dane: 'Dane klienta',
  email: 'E-mail',
  typ: 'Typ',
  licencja: 'Licencja',
  demo: 'Wykorzystane demo',
};
/** Treści z karty W-23. */
export const OCZEKUJACE = {
  tytul: 'Oczekujące',
  pusta: 'Nikt nie czeka na dostęp.',
  kolumny: ['Osoba', 'Organizacja', 'Rodzaj', 'Czeka od', 'Czynności'],
  maDemo: 'Ma demo',
  bezWyboru: 'Bez wyboru',
  odDzisiaj: 'od dzisiaj',
  przypisz: 'Przypisz do organizacji',
  przypisujemy: 'Przypisujemy…',
  odrzuc: 'Odrzuć',
  odrzucamy: 'Odrzucamy…',
  odrzucona: 'Prośba jest odrzucona.',
  poOdrzuceniu: 'Osoba zobaczy odmowę na swoim koncie. Konto i demo zostają, a prośbę można wysłać ponownie.',
  maDostep: 'Osoba ma dostęp.',
  bezWiadomosci: 'Osoba ma dostęp, ale wiadomość nie została wysłana.',
  wyslijPonownie: 'Wyślij ponownie',
  wysylamy: 'Wysyłamy…',
  wyslana: 'Wiadomość jest wysłana.',
  nieWyslana: 'Nie udało się wysłać wiadomości. Spróbuj ponownie.',
  awaria: 'Nie udało się zapisać. Spróbuj ponownie.',
  brakStanowisk: 'W tej jednostce nie ma wolnego stanowiska. Zwiększ liczbę stanowisk albo wybierz inną jednostkę.',
  zmienione: 'Te dane zmieniły się w międzyczasie. Twoja decyzja nie jest zapisana.',
  organizacja: 'Organizacja',
  wybierz: 'Wybierz',
  nowa: 'Nowa organizacja',
  klienci: 'Klienci',
  znanyNip: 'Klient z podanym NIP już istnieje, więc jest wybrany.',
  jednostka: 'Jednostka',
  licencjaZostaje: 'Licencja organizacji się nie zmieni.',
  nazwa: 'Nazwa organizacji',
  typ: 'Typ',
  nip: 'NIP',
  pierwszaJednostka: 'Pierwsza jednostka',
  stanowiska: 'Stanowiska',
  demoDlaNowej: 'Organizacja dostanie demo na 14 dni.',
  rola: 'Rola',
};
/** Lista osób, które chcą dostać wiadomość o starcie Redacty (W-24). */
export const ZAPISY = {
  tytul: 'Zapisy na start',
  opis: 'Osoby, które potwierdziły e-mail i czekają na start Redacty. Pobranie i usunięcie trafiają do dziennika.',
  pusta: 'Nikt jeszcze się nie zapisał.',
  brakPasujacych: 'Nikt nie pasuje do filtra. Zmień go albo wyczyść.',
  szukaj: 'Szukaj po adresie lub organizacji',
  miejsce: 'Gdzie użyje Redacty',
  prezentacja: 'Prezentacja',
  wszystkie: 'Wszystkie',
  chce: 'Chce zobaczyć',
  kolumny: ['Osoba', 'Gdzie użyje Redacty', 'Prezentacja', 'Strona', 'Zapis potwierdzony', 'Czynności'],
  pobierz: 'Pobierz całą listę',
  pobieramy: 'Pobieramy…',
  pobrana: 'Lista jest pobrana. Zwykle trafia do folderu Pobrane.',
  niePobrana: 'Nie udało się pobrać listy. Spróbuj ponownie.',
  usun: 'Usuń',
  usuwamy: 'Usuwamy…',
  usunac: 'Usunąć zapis?',
  poUsunieciu: 'Ta osoba nie dostanie wiadomości o starcie. Tego nie da się cofnąć.',
  usuniety: 'Zapis jest usunięty.',
  nieUsuniety: 'Nie udało się usunąć zapisu. Spróbuj ponownie.',
  juzUsuniety: 'Tego zapisu już nie było na liście.',
};
export const MIEJSCA: Record<MiejsceUzycia, string> = {
  urzad: 'Urząd lub samorząd', firma: 'Firma', iod: 'Inspektor ochrony danych', samodzielnie: 'Samodzielnie',
};
/** Skąd przyszedł zapis: strony z formularzem i „Powiadom mnie”. */
export const STRONY_ZAPISU: Record<string, string> = {
  '/': 'Strona główna',
  '/anonimizacja-dokumentow-bip': 'Anonimizacja w BIP',
  '/sprawdzenie-dokumentu-rodo-ai-act': 'Dokument a RODO i AI Act',
  '/umowa-powierzenia-rodo': 'Umowa powierzenia RODO',
  '/klauzula-informacyjna-rodo': 'Klauzula informacyjna',
  '/polityka-korzystania-z-ai': 'Polityka korzystania z AI',
  konto: 'Konto w serwisie',
  word: 'Panel w Wordzie',
};
export const maDostepDo =(dzien: string) => `${OCZEKUJACE.maDostep} Organizacja ma demo do ${data(dzien)}.`;
/** E-005: założenie orkiestratora, czeka na potwierdzenie właściciela. Treść jest tylko tutaj. */
export const przypisanaBezDostepu = (stan: StanLicencji) =>
  `Osoba jest przypisana, ale licencja organizacji nie daje dostępu. Stan licencji: ${STANY_LICENCJI[stan]}.`;
export const wolneStanowiska = (nazwa: string, wolne: number) => `${nazwa} (wolne stanowiska: ${wolne})`;
export const ileOsob = (n: number) => liczba(n, 'osoba', 'osoby', 'osób');
/** Dzień w Polsce, od którego osoba czeka, i ile to już trwa. */
export function czekaOd(iso: string, teraz = new Date()) {
  const dzien = dzisWWarszawie(new Date(iso));
  const dni = Math.round((Date.parse(dzisWWarszawie(teraz)) - Date.parse(dzien)) / 86_400_000);
  return { dzien: data(dzien), ile: dni > 0 ? liczba(dni, 'dzień', 'dni', 'dni') : OCZEKUJACE.odDzisiaj };
}
export const konczySieZa = (dni: number) => `Kończy się za ${liczba(dni, 'dzień', 'dni', 'dni')}`;
export const CO_DALEJ = {
  tytul: 'Co dalej?',
  kroki: [
    'Uzupełnisz licencję i datę podpisania umowy.',
    'Dodasz osoby, które mają mieć dostęp.',
    'Każda osoba dostanie zaproszenie do założenia konta.',
  ],
};
export const DZIENNIK = {
  opis: 'Kto i kiedy zmienił dostęp, licencję lub listę. Wpisów nie da się edytować.',
  organizacja: 'Organizacja',
  wszystkie: 'Wszystkie',
  /** Gdy lista klientów się nie wczytała, a adres wskazuje organizację. */
  bezNazwy: 'Wybrana organizacja',
  kolumny: ['Kiedy', 'Kto', 'Co się zmieniło', 'Czego dotyczy', 'Przed i po'],
};
export const KONTA_OPIS = 'Konto bez uprawnień nie ma dostępu do panelu. Logowanie wymaga hasła i kodu z aplikacji.';
/** Do czego daje dostęp każda rola ISKT: kolumny w tabeli kont. */
export const DOSTEP_ROL: [RolaIskt, string][] = [
  ['administrator', 'Klienci i licencje'], ['ekspert', 'Listy kontrolne'], ['zatwierdzajacy', 'Zatwierdzanie list'],
];
export const takNie = (wartosc: boolean) => (wartosc ? 'Tak' : 'Nie');

/** RRRR-MM-DD na DD.MM.RRRR. */
export const data = (d: string | null) => (d ? d.split('-').reverse().join('.') : 'brak');

const czas = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Warsaw' });
/** Chwila z API na datę i godzinę w Polsce. */
export const chwila = (iso: string) => czas.format(new Date(iso));

export const dzisWWarszawie = (teraz = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(teraz);

export function liczba(n: number, jeden: string, kilka: string, wiele: string) {
  const d = n % 10;
  const s = n % 100;
  const forma = n === 1 ? jeden : d >= 2 && d <= 4 && (s < 12 || s > 14) ? kilka : wiele;
  return `${n} ${forma}`;
}
