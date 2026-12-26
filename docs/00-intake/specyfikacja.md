# Specyfikacja: Redacta, wersja pokazowa

Zlecenie: `docs/00-intake/zrodlo.md`. Zlecono (UTC): 2026-12-26T20:42Z.

## Cel i kontekst

Urzędnik, inspektor ochrony danych albo prawnik ręcznie sprawdza, czy umowa powierzenia ma wszystko, czego wymaga RODO. Redacta robi to w panelu Worda: znajduje brakujące zapisy, podaje podstawę prawną i proponuje wzór. Tło i ustalenia: `zrodla/dokument-startowy.md`.

To pierwsze z kilku zleceń. Jego rezultat: osoba spoza zespołu sama przechodzi od otwarcia umowy powierzenia w Wordzie do raportu PDF, a ISKT może pokazywać działający produkt na swoim iMacu. Aplikacji jeszcze nie ma.

Decyzją właściciela z 26 grudnia 2026 ta wersja działa bez oceny AI. Redacta stwierdza, czy zapis jest, a jego treść ocenia człowiek. Tekst dokumentu w ogóle nie opuszcza komputera.

Właściciel zaakceptował specyfikację 26 grudnia 2026 i zdecydował, że na razie wszystko działa lokalnie: serwis i Supabase na iMacu ISKT, a próby w Wordzie na innym Macu z nowszym Wordem.

## Użytkownicy

| Grupa | Potrzeba | Uprawnienia |
|---|---|---|
| Użytkownik (urzędnik, IOD, prawnik) | Szybko znaleźć braki w umowie i udokumentować przegląd | Sprawdza dokumenty, decyduje o wynikach, pobiera raport, widzi własne konto |
| Administrator Redacty (ISKT) | Uruchomić klienta bez programisty | Organizacje, osoby, licencje, dziennik; bez treści dokumentów |
| Ekspert merytoryczny (ISKT) | Utrzymywać przepisy i listy | Szkice list, przepisy, umowy testowe, testy |
| Zatwierdzający (właściciel) | Odpowiadać za treść list | Publikacja i wycofanie wersji |

## Zakres

W zakresie:

- test wykonalności w Wordzie jako pierwszy krok, po którym właściciel decyduje o dalszej budowie;
- konto, logowanie, licencje i panel ISKT;
- lista „Umowa powierzenia”: odczyt, wynik na komputerze, decyzje, raport.

Poza zakresem, późniejsze zlecenia:

- ocena treści przez AI, ukrywanie danych przed wysłaniem i limit sprawdzeń; szkice kart: `odlozone/W-10.md`, `odlozone/W-09.md`;
- wdrożenie w internecie: Vercel, Supabase Cloud, domena i prawdziwa wysyłka poczty;
- próby w Wordzie na Windows, w przeglądarce, na koncie Personal lub Family i w Office 2024;
- klauzula informacyjna, polityka korzystania z AI, „Przygotuj do AI”, „Przywróć dane”;
- tryb demo dla osób indywidualnych, Microsoft Marketplace, testy bezpieczeństwa przed sprzedażą;
- płatności przez Easytools, panel klienta, automatyczne śledzenie prawa, rozpoznawanie nazwisk.

Numery W-09 i W-10 zostają zarezerwowane dla odłożonych funkcji.

## Wymagania

### W-01: Test wykonalności w Wordzie (musi) (bez karty: jednorazowy test techniczny, nie funkcja użytkowa)

Jako właściciel chcę wiedzieć, co Word naprawdę pozwala zrobić, aby nie budować ekranów, które nie zadziałają.

- W-01/K1: Given prototyp panelu, when osoba testująca wykonuje próby w Wordzie na drugim Macu, then powstaje tabela wyników z wersją Worda i systemu, a pozostałe środowiska mają wpis „niesprawdzone” (ręcznie: prawdziwy Word).
- W-01/K2: Given umowa licząca 60 stron z tabelami, przypisami, stopkami i komentarzami, when prototyp ją czyta, then znany jest czas odczytu i lista pominiętych części.
- W-01/K3: Given Word na drugim Macu, when prototyp przechodzi do miejsca w tekście, pokazuje podkreślenie, wstawia i cofa śledzoną zmianę oraz komentarz, then przy każdej czynności jest wynik „działa” albo wybrany zamiennik.
- W-01/K4: Given Word na drugim Macu, when prototyp pobiera PDF z polskimi znakami, tworzy kopię dokumentu z etykietami, przywraca z niej dane i utrzymuje sesję po ponownym uruchomieniu Worda, then wynik każdej próby jest w tabeli.
- W-01/K5: Given gotowa tabela, when właściciel ją czyta, then zapisuje decyzję: dalej, dalej ze zmianą zakresu albo stop.

### W-02: Konto w serwisie Redacty (musi)

Jako pracownik organizacji chcę założyć własne konto, aby korzystać z Redacty bez konta Microsoft.

- Given adres na liście osób organizacji, when potwierdzam go kodem, then mam dostęp.

### W-03: Logowanie w Wordzie i ekrany dostępu (musi)

Jako użytkownik chcę zalogować się w panelu Worda i wiedzieć, dlaczego nie mam dostępu, aby nie zgadywać, co zrobić.

- Given aktywne konto na nowym komputerze, when podaję hasło i kod, then widzę wybór listy.

### W-04: Licencje i dostęp (musi)

Jako ISKT chcę, aby o dostępie decydował serwer, aby nie dało się go obejść we wtyczce.

- Given brak ważnej licencji, when zapytanie o wzór zapisu omija panel, then serwer odmawia.

### W-05: Panel ISKT, klienci i osoby (musi)

Jako administrator Redacty chcę założyć organizację, osoby i licencję, aby uruchomić klienta bez programisty.

- Given nowa organizacja z licencją i osobą, when osoba zakłada konto, then loguje się w Wordzie i widzi swój plan.

### W-06: Panel ISKT, przepisy i listy kontrolne (musi)

Jako zatwierdzający chcę publikować tylko przetestowane wersje list, aby klient nie dostał błędnej podstawy prawnej.

- Given szkic bez aktualnych testów, when próbuję go opublikować, then dostaję odmowę.

### W-07: Wybór listy i odczyt dokumentu (musi)

Jako użytkownik chcę, aby Redacta przeczytała cały dokument i ostrzegła, czego nie sprawdzi, aby znać granice wyniku.

- Given dokument ze śledzonymi zmianami, when go sprawdzam, then widzę ostrzeżenie.

### W-08: Wynik sprawdzenia na komputerze (musi)

Jako użytkownik chcę od razu zobaczyć brakujące zapisy bez wysyłania tekstu, aby bezpiecznie sprawdzić poufną umowę.

- Given umowa z 2 brakami, when ją sprawdzam, then w 2 sekundy widzę te braki.

### W-11: Decyzje przy wynikach (musi)

Jako użytkownik chcę wstawić zapis, dodać komentarz, pominąć wynik albo potwierdzić treść, aby zamknąć przegląd w Wordzie.

- Given wynik z propozycją, when wybieram „Wstaw zapis”, then w dokumencie jest śledzona zmiana, którą mogę cofnąć.

### W-12: Raport PDF (musi)

Jako użytkownik chcę pobrać raport, aby udokumentować przegląd dla IOD lub audytora.

- Given sprawdzona umowa, when wybieram „Zapisz PDF”, then dostaję plik z wersją listy, wynikami i decyzjami.

### W-13: Moje konto w panelu (powinno)

Jako użytkownik chcę widzieć ważność licencji i zmiany w listach, aby nie pracować na nieaktualnym wyniku.

- Given zmieniona lista, when otwieram „Moje konto”, then widzę, ile punktów się zmieniło.

### W-14: Ochrona danych i oddzielenie klientów (musi) (bez karty: wymaganie niefunkcjonalne)

Jako klient chcę mieć pewność, że nikt obcy nie widzi moich danych, a treść dokumentów nie trafia na serwer.

- W-14/K1: Given dwie organizacje, when osoba z jednej odpytuje API lub bazę o dane drugiej, then nie dostaje niczego; test obejmuje każdą tabelę.
- W-14/K2: Given dokument ze zdaniem kontrolnym, when przechodzi pełny przebieg od odczytu do raportu, then zdania nie ma w ruchu sieciowym, bazie, logach ani zgłoszeniach błędów.
- W-14/K3: Given publiczne repo, when CI skanuje zmiany, then nie ma w nim sekretów, prawdziwej listy ani umów testowych właściciela.

### W-15: Dostępność i obsługiwane wersje Worda (musi) (bez karty: wymaganie niefunkcjonalne)

Jako użytkownik klawiatury albo czytnika ekranu chcę przejść cały przebieg bez myszy.

- W-15/K1: Given każdy ekran panelu i serwisu, when działa automatyczne sprawdzenie WCAG 2.1 AA, then nie ma naruszeń.
- W-15/K2: Given panel o szerokości 320 px i powiększeniu 200%, when przechodzę główny przebieg klawiaturą, then każda czynność jest dostępna.
- W-15/K3: Given Word na drugim Macu, when osoba testująca przechodzi od umowy do raportu, then kończy bez pomocy (ręcznie: prawdziwy Word).

## Karty funkcji

| Wymaganie | Karta | Rodzaj (pelna, skrocona) | Ekrany z designu |
|---|---|---|---|
| W-02 | `funkcje/W-02.md` | pelna | `Serwis.dc.html` |
| W-03 | `funkcje/W-03.md` | pelna | `Panel.dc.html`: login, czeka, wygasla |
| W-04 | `funkcje/W-04.md` | pelna | ekrany W-03 i W-13 |
| W-05 | `funkcje/W-05.md` | pelna | `PanelOrganizacje.dc.html` |
| W-06 | `funkcje/W-06.md` | pelna | `PanelListy.dc.html` |
| W-07 | `funkcje/W-07.md` | pelna | `Panel.dc.html`: start |
| W-08 | `funkcje/W-08.md` | pelna | `WynikiWstepne.dc.html`, `Panel.dc.html`: wyniki |
| W-11 | `funkcje/W-11.md` | pelna | `Szczegol.dc.html`, `Pominiecie.dc.html` |
| W-12 | `funkcje/W-12.md` | skrocona | `Raport.dc.html` |
| W-13 | `funkcje/W-13.md` | skrocona | `Konto.dc.html` |

## Lista startowa

Rzeczy zewnętrzne od właściciela: `docs/00-intake/lista-startowa.md`. Realizacja nie startuje, dopóki lista ma otwarte pozycje. Decyzją właściciela treść listy „Umowa powierzenia” i umowy testowe są potrzebne przed QA kamienia 3, a nie przed startem.

## Typ projektu

Wtyczka Office z dwiema aplikacjami webowymi (serwis, panel ISKT) i serwerem.

| Konsekwencja | Ustalenie |
|---|---|
| Narzędzia testowe | Vitest dla silnika i logiki, test manifestu, pgTAP dla bazy, Playwright (chromium, webkit) dla serwisu, panelu ISKT i panelu Worda z atrapą Office.js |
| Dodatkowe punkty DoD | Każda zmiana operacji na dokumencie ma scenariusz ręczny w Wordzie |
| Ograniczenia runnera | Agenci nie sterują Wordem, a CI go nie ma; automatyczne są tylko testy z atrapą. Bez adresu stagingu CI pomija testy stagingu, więc E2E działa w CI na zbudowanej aplikacji |
| Kroki ręczne właściciela | Na drugim Macu: zaufanie lokalnemu certyfikatowi HTTPS, instalacja wtyczki z pliku i próby w Wordzie |

## Stack

| | Wybór | Uzasadnienie |
|---|---|---|
| Rekomendacja | TypeScript w jednym repo pnpm: panel w Office.js, React, Fluent UI i Vite; serwis w Astro; panel ISKT w React i Vite; Supabase (Postgres, Auth, Edge Functions z Hono); pdfmake i fflate w panelu; klasyczny manifest XML | Jeden język i wspólny silnik reguł dla panelu, testów i panelu ISKT; manifest XML działa też w Office 2024 |
| Alternatywa | Next.js dla serwisu i panelu ISKT razem z API zamiast Astro i Edge Functions | Mniej aplikacji, ale logika dostępu dzieli się między dwa serwery |

## Hosting

Lokalnie na iMacu ISKT. Serwis, panel ISKT i panel w Wordzie działają pod lokalnym adresem HTTPS, a baza, logowanie i API w lokalnym Supabase (`shctl db`). Kody i zaproszenia trafiają do lokalnej skrzynki testowej, a nie na prawdziwe adresy.

Vercel i Supabase Cloud we Frankfurcie to późniejsze zlecenie. Budowa ma pozwolić na przeniesienie przez zmianę konfiguracji, bez przepisywania kodu.

## Design

Źródłem układu i tekstów są `zrodla/makiety/`, `zrodla/sciezka-uzytkownika.html` i `zrodla/logo/`. Makiety nie wyświetlają się samodzielnie, bo brakuje silnika `support.js`; służą jako opis układu, kolorów i treści. Układ pochodzi z makiet, kolory dopasowujemy do zieleni logo, a czcionki są w aplikacji. Brakujące ekrany wymieniają karty; powstają z tych samych komponentów. Właściciel nie musi nic więcej dostarczać.

## Kroki ręczne właściciela

- Potwierdzenie drugiego Maca z Wordem co najmniej 16.76; później zatwierdzenie treści listy i umów testowych.
- Zaufanie lokalnemu certyfikatowi i instalacja wtyczki w Wordzie, według instrukcji z zadania W-01.
- Próby w Wordzie w W-01 i przed odbiorem.
- Decyzja po teście wykonalności.
- Wprowadzenie prawdziwej listy do bazy przez panel ISKT i jej zatwierdzenie.
- Przed pierwszym klientem, poza tym zleceniem: regulamin, umowa powierzenia, ocena skutków i opinia radcy.

## Ryzyka

| Obszar | Ocena (tak, nie, do ustalenia) | Skutek |
|---|---|---|
| Auth i RLS, role użytkowników | tak | ADR w 04-plan: uwierzytelnianie, urządzenia, role i izolacja klientów. Wiadomo: Supabase Auth, kod na nowym komputerze, drugi składnik dla ISKT |
| Płatności | nie | Poza zakresem |
| Dane osobowe | tak | ADR w 04-plan: dane kont, retencja i logi. Wiadomo: baza lokalna na iMacu, treść dokumentów nie trafia na serwer; administrator danych konta do potwierdzenia przez radcę |
| AI przetwarzające dane użytkowników | nie | Odłożone; model danych ma pozwolić dodać ocenę później |
| Migracje bazy produkcyjnej | nie | Produkcji jeszcze nie ma; migracje od początku zgodne wstecz |
| Upload plików, integracje zewnętrzne | tak | ADR w 04-plan: integracja z Office.js i odczyt pliku .docx, po wynikach W-01 |
| Płatne usługi, sekrety, nowe konta | nie | Wszystko lokalnie; ADR w 04-plan: środowiska i sekrety, z późniejszym przejściem do chmury |
| Utrata danych w lokalnej bazie | tak | ADR w 04-plan: środowiska. Reset bazy przy pracy agentów kasuje dane wpisane w panelu, więc plan ma rozdzielić bazę pokazową od roboczej albo dać kopię i odtwarzanie list oraz umów testowych poza repo |
| Publiczne repo a treść list | tak | ADR w 04-plan: listy i umowy testowe tylko w bazie, w repo dane przykładowe |
| Word blokuje potrzebną funkcję | do ustalenia | ADR w 04-plan: zamienniki; rozstrzyga W-01 przed resztą budowy |

## Szacunek poglądowy

| Miara | Wartość |
|---|---|
| Zadania | Około 12 |
| Czas kalendarzowy | Zależy głównie od listy startowej i prób w Wordzie; termin po W-01 |
| Czas właściciela | Około 7 godzin bez przygotowania treści listy: przygotowanie drugiego Maca i instalacja wtyczki 1, próby w Wordzie 3, checkpointy i odbiór 3 |

## Tryb procesu

M: nowy projekt z logowaniem i danymi osobowymi; całość Redacty ma skalę trybu L, którego w etapie A nie ma, więc zakres podzielono na kolejne zlecenia M.

## Do potwierdzenia

Właściciel potwierdził wszystkie 24 pozycje 26 grudnia 2026, akceptując specyfikację.

| Nr | Karta | Pytanie albo założenie | Proponowana odpowiedź | Źródło (zdecyduj sam, luka bez pytania) |
|---|---|---|---|---|
| 1 | W-05 Z3 | Pokaz przed podpisaniem umów | Dostęp pokazowy do 30 dni, tylko na dokumentach fikcyjnych; użytkownik widzi o tym stały pasek w Wordzie | zgłoszenie review, potwierdzone przez właściciela |
| 2 | W-02 Z1 | Kto jest administratorem danych konta | Na ekranie ISKT, jak w makiecie; radca potwierdza przed pierwszym klientem | luka bez pytania |
| 3 | W-02 Z2 | Regulamin i informacja o danych nie są jeszcze napisane | W wersji pokazowej strona z napisem „Wersja robocza” | luka bez pytania |
| 4 | W-02 Z3 | Blokada po błędnych próbach | 5 prób, potem 15 minut przerwy | luka bez pytania |
| 5 | W-03 Z1 | Makieta nie ma ekranu kodu na nowym komputerze | Taki sam układ jak ekran kodu w serwisie | luka bez pytania |
| 6 | W-03 Z2 | Po wygaśnięciu makieta obiecuje kilka sprawdzeń | Zostaje samo szukanie braków, bez wzorów zapisów | luka bez pytania |
| 7 | W-03 Z3 | Adres, na który idą prośby o dostęp | Jeden adres ISKT ustawiany w konfiguracji, podasz go przed wdrożeniem | luka bez pytania |
| 8 | W-04 Z1 | Limit sprawdzeń bez oceny AI | Nie ma limitu; licznik dodamy razem z AI | luka bez pytania |
| 9 | W-05 Z1 | Lista osób z pliku | Później; na pokaz wystarczy dodawanie pojedynczo | luka bez pytania |
| 10 | W-05 Z2 | Pierwsze konto administratora | Zakłada je programista jednorazową komendą, następne dodaje administrator | luka bez pytania |
| 11 | W-06 Z1 | Próg zaliczenia testów | Wszystkie krytyczne i 90% pozostałych; do korekty po pierwszych wynikach | luka bez pytania |
| 12 | W-06 Z2 | Dodawanie tekstu przepisu | Ręcznie, artykuł po artykule; na pokaz wystarczą przepisy użyte na liście | luka bez pytania |
| 13 | W-07 Z1 | Największy dokument | 60 stron, do korekty po teście w Wordzie | luka bez pytania |
| 14 | W-07 Z2 | Dwie listy z następnego zlecenia na ekranie | Widoczne, ale nieaktywne, z napisem „Wkrótce” | luka bez pytania |
| 15 | W-08 Z1 | Wzór zapisu | Pobierany z serwera po otwarciu punktu, tylko przy ważnej licencji | luka bez pytania |
| 16 | W-08 Z2 | Co trafia na serwer | Kto, kiedy, wersja listy, statusy i decyzje; bez tekstu, cytatów i nazwy pliku | luka bez pytania |
| 17 | W-11 Z1 | Gdzie trafia brakujący zapis | Tam, gdzie użytkownik ustawi kursor; panel prosi o wskazanie miejsca | luka bez pytania |
| 18 | W-11 Z2 | Znaleziony zapis: zamiana czy dopisanie | Dopisanie po zdaniu; stare zdanie użytkownik usuwa sam | luka bez pytania |
| 19 | W-11 Z3 | Nowy przycisk „Treść wystarcza”, którego nie ma w makiecie | Tak, bo bez AI to użytkownik ocenia treść; raport pisze, że ocenił ją człowiek | luka bez pytania |
| 20 | W-12 Z1 | Nazwa dokumentu w raporcie | Tak, bo raport zostaje u użytkownika; na serwer nazwa nie trafia | luka bez pytania |
| 21 | W-12 Z2 | Imię i nazwisko osoby sprawdzającej | Tak, obok daty | luka bez pytania |
| 22 | W-13 Z1 | Kto widzi liczbę sprawdzeń jednostki | Każda osoba z tej jednostki widzi samą liczbę, bez nazwisk | luka bez pytania |
| 23 | specyfikacja | Ukrywanie danych odłożone razem z AI | Tak, bo bez wysyłania tekstu nie ma czego ukrywać | luka bez pytania |
| 24 | specyfikacja | Jakość oceny bez AI | Redacta stwierdza obecność zapisu, treść ocenia człowiek | luka bez pytania |
