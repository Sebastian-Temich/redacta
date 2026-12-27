# Raport QA: 2 Konto i dostęp

Data: 2026-12-27T01:34Z
Commit: 27c9d06

## Zakres

- Kamień 2, zamknięte zadania: #7 Baza klientów, ról i licencji; #8 Panel ISKT; #9 Konto w serwisie; #10 Logowanie w panelu Worda. Pominiętych brak.
- Przepływy: organizacja i osoba w panelu ISKT → zaproszenie w skrzynce → konto w serwisie → logowanie w Wordzie z kodem komputera; „Cofnij” w panelu ISKT → blokada w otwartym Wordzie → dziennik.
- Scenariusze odbioru: O-2, O-3 i O-4, w jednym teście przez trzy aplikacje, na atrapie Worda.
- Prawdziwy Word nie był używany. Sprawdza go właściciel według `docs/07-realizacja/proba-word.md`.

## Wyniki testów

CI w PR #26, przebieg 52037920012, commit `2fad744` (testowany `main` i test QA).

| Obszar | Wynik | Uwagi |
|---|---|---|
| E2E chromium | pass 39/39 | job `e2e`, `pnpm test:e2e` |
| E2E webkit | pass 39/39 | job `e2e`; bez powtórek, brak testów niestabilnych |
| Integracja | pass | W liczbach wyżej: prawdziwe API, Supabase Auth, baza i skrzynka pocztowa w CI |
| Testy QA (`e2e/qa/`) | pass 2/2 w każdej przeglądarce | nowy `M2-konto-i-dostep.spec.ts` (O-2, O-3, O-4) i `M1-proba-calosc.spec.ts` |
| Testy jednostkowe i API | pass 431/431 | job `test` |
| Baza (pgTAP) | pass 316/316 | job `baza` w PR #25, przebieg 52036486259. W PR #26 pominięty, bo QA nie zmienia `supabase/` |
| Staging, Lighthouse | nie dotyczy | projekt działa lokalnie, `staging_url` jest pusty |

## Scenariusze odbioru

| Scenariusz | Wynik | Co sprawdza test |
|---|---|---|
| O-2 | pass | Dostęp pokazowy na 14 dni, stan „Próbna”, umowa niezaznaczona po przeładowaniu; konto z linku i kodem; w Wordzie wybór listy i pasek pokazowy |
| O-3 | pass | „Cofnij” przy otwartym panelu: API od razu 403, w Wordzie ekran blokady, zajęte stanowiska 1 → 0, wpis w dzienniku z autorem; drugi klient pracuje dalej |
| O-4 | pass | Dwie osoby z dwóch organizacji: w panelu i API tylko własne dane, API administracyjne 403, tabele niedostępne przez REST Supabase |

## Zgodność z wymaganiami

| Wymaganie | Wynik | Dowód |
|---|---|---|
| W-02 | spełnione | K1–K6: `serwis-konto.spec.ts`, `konto.test.ts`, `konto.sql`. Uwaga do K2: tras list i wzorów jeszcze nie ma i odpowiadają 404; odmowę 403 sprawdzą #13 i #14 |
| W-03 | częściowo | K1, K3, K4, K6, K7: `panel-logowanie.spec.ts`, `urzadzenia.test.ts`, test QA. K2 tylko na atrapie, prawdziwy Word ręcznie. K5 w #14: przycisk „Pokaż same braki” działa, ale wyników jeszcze nie ma |
| W-04 | częściowo | K5: `admin.test.ts`. K8: `licencje.sql`, `uprawnienia.test.ts`. K7 w #13, K1, K2 i K4 w #14, K3 i K6 w #16 |
| W-05 | częściowo | K1–K7 i K9: `iskt-klienci.spec.ts`, `admin.test.ts`, `osoby.sql`, `licencje.sql`. K8: dostęp pokazowy, stan i umowa w teście QA; sprawdzenie fikcyjnej umowy w #14 |
| W-14 | częściowo | K1: `izolacja.sql` i `rls.sql` (każda tabela), `uprawnienia.test.ts`, test QA. K3: joby `gitleaks` i `check-dod`; lokalny `gitleaks git`: 80 commitów, bez wycieków. K2 w #16 |

Kryteria oznaczone numerem zadania plan przypisuje do kamieni 3 i 4 (`docs/06-zadania/zadania.yaml`), dlatego nie są zgłoszeniami.

## Zgłoszenia

| Issue | Waga | Przyczyna | Opis |
|---|---|---|---|
| brak | | | |

## Drobne uwagi

- brak

## Przyczyny

| Źródło | Wymaganie | Kod | Test | Design | Bez przyczyny |
|---|---|---|---|---|---|
| QA M2 | 0 | 0 | 0 | 0 | 0 |

## Werdykt

PASS: scenariusze O-2, O-3 i O-4 przechodzą w obu przeglądarkach, bez błędów krytycznych i istotnych. Wynik nie potwierdza działania w prawdziwym Wordzie.
