# Raport QA: 4 Decyzje, raport i wydanie

Data: 2026-12-27T11:01Z
Commit: a10e22d

## Zakres

- Kamień 4, zamknięte zadania: #15 Decyzje przy wynikach; #16 Raport PDF; #17 Moje konto w panelu i dostępność całości; #18 Dokumentacja wydania pokazowego. Pominiętych brak.
- Przepływ: umowa z 2 brakami → wstawienie, cofnięcie, komentarz i pominięcie → raport PDF → zmiana daty licencji w panelu ISKT → w Wordzie same braki i raport bez decyzji → „Moje konto”.
- Scenariusze odbioru: O-7, O-8 i O-9 w jednym teście przez panel Worda i panel ISKT, O-10 w części z klawiaturą. Wszystkie na atrapie Worda.
- **Poza tym raportem:** prawdziwy Word, przejście przez osobę spoza zespołu (O-10) oraz prawdziwa lista i umowy testowe właściciela. Testy używają listy przykładowej z repo.

## Wyniki testów

CI w PR #36, przebieg 52097438240, commit `8ffa83b` (testowany `main` i test QA).

| Obszar | Wynik | Uwagi |
|---|---|---|
| E2E chromium | pass 65/65 | job `e2e`, `pnpm test:e2e` |
| E2E webkit | pass 65/65 | job `e2e`; bez powtórek, brak testów niestabilnych |
| Integracja | pass | W liczbach wyżej: prawdziwe API, Supabase Auth, baza i skrzynka pocztowa w CI |
| Testy QA (`e2e/qa/`) | pass 5/5 w każdej przeglądarce | nowy `M4-decyzje-raport-licencja.spec.ts` (O-7, O-8, O-9) oraz testy kamieni 1–3 |
| Testy jednostkowe i API | pass 937/937 | job `test` |
| Baza (pgTAP) | pass 478/478 | job `baza` w PR #34, przebieg 52086712375. W PR #36 pominięty; od PR #34 nic w `supabase/` się nie zmieniło |
| Staging, Lighthouse | nie dotyczy | projekt działa lokalnie, `staging_url` jest pusty |

Wcześniejszy przebieg 52092771479 (commit `168b525`) był czerwony w trzech próbach:

1. Lokalny Supabase nie uruchomił kontenera, testy nie ruszyły. Przyczyna nieustalona, w dwóch następnych uruchomieniach się nie powtórzyła.
2. Pobieranie pakietów systemowych na runnerze trwało 25 minut i przekroczyło limit, testy nie ruszyły.
3. 128 ze 130 testów przeszło. Nowy test QA padł w obu przeglądarkach, bo oczekiwał złego komunikatu. Panel działał zgodnie z kartą W-11. Poprawiony został test, nie aplikacja.

## Scenariusze odbioru

| Scenariusz | Wynik | Co sprawdza test |
|---|---|---|
| O-7 | pass | Wstawiony zapis jest śledzoną zmianą, „Cofnij” przywraca treść umowy, komentarz nie zmienia tekstu. Pominięcie punktu krytycznego bez powodu nie przechodzi |
| O-8 | pass | Tekst odczytany z PDF ma polskie znaki, wersję listy, wszystkie punkty ze statusem, ostatnie decyzje z powodem, części niesprawdzone i zastrzeżenie na każdej stronie. Cofnięte wstawienie nie trafia do raportu |
| O-9 | pass | Administrator ustawia datę końca sprzed 15 dni. W Wordzie zostają braki i raport, znikają wzory i przyciski decyzji, a „Moje konto” pokazuje „Wygasła” |
| O-10 | częściowo | Pass: droga od logowania do raportu samą klawiaturą przy 320 px i 200% (`dostepnosc.spec.ts`). Do zrobienia: osoba spoza zespołu przechodzi całość bez pomocy |

## Zgodność z wymaganiami

| Wymaganie | Wynik | Dowód |
|---|---|---|
| W-11 | spełnione na atrapie | K1–K8: `panel-decyzje.spec.ts`, `decyzje.test.tsx`, `sprawdzenia.test.ts`, `decyzje.sql`, test QA. K1 i K2 w prawdziwym Wordzie ręcznie |
| W-12 | spełnione na atrapie | K1–K6: `panel-raport.spec.ts`, `raport.test.ts`, `raport.test.tsx`, test QA. Zapis pliku z prawdziwego Worda ręcznie |
| W-13 | spełnione | K1–K3: `panel-konto.spec.ts`, `konto.test.tsx`. K1, K2, K4: `konto-panelu.test.ts`, `konto_panelu.sql` |
| W-15 | częściowo | K1, K2: `dostepnosc.spec.ts`. K3 (prawdziwy Word bez pomocy) ręcznie |
| W-04 | spełnione | Pozostałe K3, K6: `panel-raport.spec.ts`; K3 także test QA |
| W-08 | spełnione na atrapie | Pozostałe K4: `panel-decyzje.spec.ts`, `decyzje.sql`. K2 w prawdziwym Wordzie ręcznie |
| W-14 | spełnione | Pozostałe K2: `panel-raport.spec.ts` szuka zdania kontrolnego w ruchu, bazie, logach i zgłoszeniach błędów. K1: `konto_panelu.sql`, `decyzje.sql`. K3: joby `gitleaks` (80 commitów, bez wycieków) i `check-dod` |

Kroki w prawdziwym Wordzie to zaplanowana praca ręczna, a nie błąd wykonania, dlatego nie są zgłoszeniami. Z tego samego powodu otwarte zostaje W-01 z kamienia 1.

## Zgłoszenia

| Issue | Waga | Przyczyna | Opis |
|---|---|---|---|
| brak | | | |

## Drobne uwagi

- (przyczyna: kod) Limit 8 minut na instalację przeglądarek w jobie `e2e` nie przerywa od razu instalacji pakietów systemowych, która działa z uprawnieniami administratora. W przebiegu 52092771479 krok trwał 25 minut i zużył większość limitu joba. Nie dotyczy aplikacji.

## Przyczyny

| Źródło | Wymaganie | Kod | Test | Design | Bez przyczyny |
|---|---|---|---|---|---|
| QA M4 | 0 | 1 | 0 | 0 | 0 |

## Werdykt

PASS: O-7, O-8, O-9 i część O-10 z klawiaturą przechodzą w obu przeglądarkach, bez błędów krytycznych i istotnych. Wynik nie potwierdza działania w prawdziwym Wordzie, przejścia bez pomocy przez osobę spoza zespołu ani jakości prawdziwej listy właściciela. Te trzy sprawdzenia należą do odbioru.
