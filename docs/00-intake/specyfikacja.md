# Specyfikacja: anonimizacja i niedokończone miejsca

Zlecenie: `docs/00-intake/zrodlo.md`. Zlecono (UTC): 2026-12-31T17:27Z.

## Cel i kontekst

Redacta sprawdza dziś dokument, ale nie pomaga go bezpiecznie udostępnić ([specyfikacja poprzedniego cyklu](../cykle/M3-sprawdz-dokument/00-intake/specyfikacja.md)). Kto chce użyć AI albo opublikować umowę, usuwa dane ręcznie i łatwo coś pomija.

Po tym zleceniu Redacta znajduje w dokumencie dane osób i firm, pokazuje je na liście i tworzy kopię bez nich: do pracy z AI, z możliwością przywrócenia danych, albo do publikacji. Przy sprawdzaniu pokazuje też miejsca, których ktoś zapomniał uzupełnić. Dokument zostaje na komputerze.

Zasady z wcześniejszych kart obowiązują, o ile nowa karta ich nie zmienia.

## Użytkownicy

| Grupa | Potrzeba | Uprawnienia |
|---|---|---|
| Użytkownik w Wordzie | Przygotować kopię bez danych do AI albo do publikacji i wrócić do prawdziwych danych | Zalogowany, także po wygaśnięciu licencji i bez limitu w demo |
| Osoba sprawdzająca umowę | Zobaczyć nieuzupełnione miejsca przed podpisaniem | Jak przy sprawdzaniu dokumentu |

## Zakres

W zakresie:

- porównanie wykrywania: same reguły, sam model i oba razem, z decyzją właściciela,
- wykrywanie osób, firm, adresów i numerów na komputerze użytkownika oraz lista do poprawienia,
- kopia do pracy z AI i kopia do publikacji z kontrolą zapisanego pliku,
- przywrócenie danych w odpowiedzi z AI,
- niedokończone miejsca w wyniku sprawdzenia i liczba w raporcie,
- informacja o autorach i licencjach użytych reguł oraz modelu.

Poza zakresem:

- ocena treści przez AI, zgoda na wysłanie i wysyłka (W-10, kryteria W-09/K3, K4 i K6),
- dane na skanach i obrazach,
- wiele dokumentów naraz ze wspólnymi etykietami,
- wskazywanie podstawy prawnej ukrycia danych,
- chmura i publikacja w internecie.

## Wymagania

### W-09: Wykrywanie i lista danych do ukrycia (musi)

Jako użytkownik chcę zobaczyć i poprawić listę danych znalezionych w dokumencie, aby wiedzieć, co zostanie ukryte.

- Given fikcyjna umowa z dwiema osobami, firmą i adresem, when działa wykrywanie, then wszystkie cztery pozycje są na liście bez udziału użytkownika.
- Given rozpoznawanie w toku, when nagrywamy ruch sieciowy, then nie wychodzi żaden fragment dokumentu.

### W-26: Kopia dokumentu bez danych i przywracanie danych (musi)

Jako użytkownik chcę dostać kopię dokumentu bez danych i móc je potem przywrócić, aby bezpiecznie użyć AI albo opublikować dokument.

- Given umowa z danymi w treści, tabeli, nagłówku, przypisie, komentarzu i właściwościach, when powstaje kopia, then w żadnej części pliku nie ma żadnej z ukrytych wartości.
- Given kopia do pracy z AI, when użytkownik wybiera „Przywróć dane”, then tekst akapitów jest identyczny z oryginałem.

### W-27: Niedokończone miejsca (powinno)

Jako osoba sprawdzająca umowę chcę zobaczyć nieuzupełnione miejsca, aby nie podpisać dokumentu z lukami.

- Given tekst z „[data]”, „[nazwa usługi]”, „____”, „……” i „do uzupełnienia”, when działa sprawdzenie, then lista ma pięć miejsc.

## Karty funkcji

| Wymaganie | Karta | Rodzaj (pelna, skrocona) | Ekrany z designu |
|---|---|---|---|
| W-09 | `funkcje/W-09.md` | pelna | `word-PanelStart.png`, `word-PanelAnonimizacja.png` |
| W-26 | `funkcje/W-26.md` | pelna | `word-PanelStart.png`, `word-PanelAnonimizacja.png`, `word-PanelKopiaAI.png`, `word-PanelKopiaBIP.png`, `word-PanelPrzywroc.png` |
| W-27 | `funkcje/W-27.md` | skrocona | `word-PanelRaport.png`; sekcję wyniku opisuje karta |

Plansze są w `docs/00-intake/zrodla/anonimizacja/`.

## Lista startowa

`docs/00-intake/lista-startowa.md`. Nic nie blokuje startu.

## Typ projektu

Web i wtyczka Office, bez zmian względem poprzedniego cyklu.

| Konsekwencja | Ustalenie |
|---|---|
| Narzędzia testowe | Vitest, Playwright (chromium, webkit) z atrapą Worda, axe; pomiar wykrywania w Node |
| Dodatkowe punkty DoD | Tylko fikcyjne teksty; kontrola rozpakowanej kopii w testach; brak danych i etykiet w logach oraz w ruchu sieciowym |
| Ograniczenia runnera | Brak Worda na serwerze: otwieranie kopii, układ i szybkość sprawdza właściciel (W-09/K12, W-26/K10) |
| Kroki ręczne właściciela | Niżej |

## Stack

| | Wybór | Uzasadnienie |
|---|---|---|
| Rekomendacja | Reguły Let It Be przeniesione do TypeScriptu; model tylko, gdy pokaże to porównanie (#115); kopia z pakietu .docx w panelu | Działa na komputerze użytkownika i bez opłat; reguły mają licencję Apache 2.0 |
| Alternatywa | Rozpoznawanie na serwerze albo w usłudze zewnętrznej | Dokument opuściłby komputer; karta W-09 to wyklucza |

## Hosting

Bez zmian: lokalnie na iMacu.

## Design

Paczka `redacta-anonimizacja`. W repozytorium są plansze bez treści list właściciela. Stany bez planszy (usuwanie klucza, potwierdzenie listy, kopia zatrzymana przez kontrolę, nieznana etykieta, brak klucza, obrazy, łączenie pozycji) powstają z istniejących komponentów według tekstów z kart.

## Kroki ręczne właściciela

| Krok | Kiedy |
|---|---|
| Decyzja, czy dodajemy model | Po porównaniu (#115), przed planem |
| Próba obu kopii i przywracania w Wordzie na Macu i w przeglądarce | Przed odbiorem |
| Próba w Wordzie na Windows | Przed pierwszym klientem; wymaga komputera z Windows |

## Ryzyka

| Obszar | Ocena (tak, nie, do ustalenia) | Skutek |
|---|---|---|
| Dane osobowe | tak | Lista i klucz zawierają dane. ADR w 04-plan: mapa etykiet i klucz (tylko komputer użytkownika, 30 dni, usuwanie na żądanie, wspólny komputer i zmiana konta, brak danych w logach) |
| Pominięte dane | tak | Żadne wykrywanie nie jest pełne. ADR w 04-plan: wykrywanie danych (wynik porównania, próg 10% osób, potwierdzenie listy, teksty bez obietnicy pełnej anonimizacji) |
| Dane pozostawione w pliku kopii | tak | Tekst jest też w komentarzach, polach, linkach i właściwościach. ADR w 04-plan: kopia dokumentu (które części pliku zamieniamy, usuwamy albo odrzucamy, kontrola po zapisie) |
| Model w przeglądarce | do ustalenia | Rozmiar, szybkość i pamięć w Wordzie. ADR w 04-plan: wykrywanie danych (wersja, skrót, miejsce plików, działanie bez modelu) |
| Cudzy kod i licencje | tak | Apache 2.0, ewentualnie CC BY 4.0. ADR w 04-plan: wykrywanie danych (zakres przeniesionych plików, autorzy, oznaczenie zmian) |
| Zmiana dokumentu przez Redactę | tak | Przywracanie zmienia otwarty dokument. ADR w 04-plan: kopia dokumentu (oryginał bez zmian, przywracanie tylko na polecenie) |
| Migracje, Auth i RLS, płatności | nie | Funkcje nie używają serwera; liczba niedokończonych miejsc jest tylko w raporcie na komputerze |
| AI przetwarzające dane | nie | Model rozpoznający nazwiska działałby lokalnie; ocena AI jest poza zakresem |

## Szacunek poglądowy

| Miara | Wartość |
|---|---|
| Zadania | 7–8, razem z porównaniem |
| Czas kalendarzowy | 1–2 dni po decyzji o modelu |
| Czas właściciela | ok. 1,5 godziny: decyzja o modelu, próby w Wordzie |

## Tryb procesu

Tryb M: zlecenie dotyczy danych osobowych i tworzy pliki, które użytkownik może opublikować.

## Do potwierdzenia

Założenia kart oznaczone „potwierdzone” właściciel zatwierdził 2026-12-30 i tu ich nie powtarzamy.

| Nr | Karta | Pytanie albo założenie | Proponowana odpowiedź | Źródło (zdecyduj sam, luka bez pytania) |
|---|---|---|---|---|
| Z9 | W-09 | Data urodzenia | Nie szukamy jej automatycznie, bo karta wymienia zamknięty zakres; użytkownik dodaje ją zaznaczeniem | luka bez pytania |
| Z6 | W-26 | Gdzie użytkownik usuwa klucz do przywracania | „Usuń klucz” na ekranie gotowej kopii i na ekranie „Przywróć dane”, tam także „Usuń wszystkie klucze”; oba z potwierdzeniem | luka z review |
