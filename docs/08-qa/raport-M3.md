# Raport QA: 3 Sprawdzenie umowy

Data: 2026-12-27T05:26Z
Commit: 77b4b7d

## Zakres

- Kamień 3, zamknięte zadania: #11 Silnik szukania zapisów i lista przykładowa; #12 Panel ISKT, przepisy, listy, testy i publikacja; #13 Wybór listy i odczyt dokumentu z ostrzeżeniami; #14 Wynik sprawdzenia i wzór zapisu. Pominiętych brak.
- Przepływ: zmiana punktu w panelu ISKT → test na fikcyjnej umowie → publikacja → nowa wersja i inny wynik w Wordzie → wycofanie → poprzednia wersja i poprzedni wynik.
- Scenariusze odbioru: O-5 i O-6, w jednym teście przez panel ISKT i panel Worda, na atrapie Worda.
- Prawdziwy Word nie był używany. Sprawdza go właściciel według `docs/07-realizacja/proba-word.md`.
- **Poza tym raportem:** prawdziwa lista 12 punktów i co najmniej 20 fikcyjnych umów właściciela. Szkice są gotowe poza repo i czekają na jego akceptację, import i publikację. Testy używają listy przykładowej z repo.

## Wyniki testów

CI w PR #31, przebieg 52061657853, commit `5651363` (testowany `main` i test QA).

| Obszar | Wynik | Uwagi |
|---|---|---|
| E2E chromium | pass 49/49 | job `e2e`, `pnpm test:e2e` |
| E2E webkit | pass 49/49 | job `e2e`; bez powtórek, brak testów niestabilnych |
| Integracja | pass | W liczbach wyżej: prawdziwe API, Supabase Auth, baza i skrzynka pocztowa w CI |
| Testy QA (`e2e/qa/`) | pass 4/4 w każdej przeglądarce | nowy `M3-sprawdzenie-umowy.spec.ts` (O-5, O-6) oraz testy kamieni 1 i 2 |
| Testy jednostkowe i API | pass 823/823 | job `test` |
| Baza (pgTAP) | pass 434/434 | job `baza` w PR #30, przebieg 52060391764. W PR #31 pominięty, bo QA nie zmienia `supabase/` |
| Staging, Lighthouse | nie dotyczy | projekt działa lokalnie, `staging_url` jest pusty |

## Scenariusze odbioru

| Scenariusz | Wynik | Co sprawdza test |
|---|---|---|
| O-5 | pass | Bez testów przycisk publikacji jest zablokowany, API odpowiada 409, a Word zostaje na starej wersji. Po testach i publikacji Word dostaje nową wersję i pokazuje 1 brak zamiast 2. Po wycofaniu wraca poprzednia wersja i 2 braki |
| O-6 | pass | Fikcyjna umowa ze śledzoną zmianą: dokładnie 2 braki w 2 sekundy od kliknięcia, ostrzeżenie przed sprawdzeniem i przy wyniku. Zapis obecny tylko w śledzonej zmianie nie jest uznany za istniejący |

## Zgodność z wymaganiami

| Wymaganie | Wynik | Dowód |
|---|---|---|
| W-06 | spełnione | K1–K3, K6: `iskt-listy.spec.ts`, `redakcja.test.ts`. K7: `redakcja.test.ts`. K4, K5: `panel-start.spec.ts`, `listy.test.ts`, test QA. K8: `panel.test.ts`, `listy.test.ts` |
| W-07 | spełnione na atrapie | K1, K2: `dokument.test.ts` na plikach .docx. K3–K6: `panel-start.spec.ts`. K1 i K6 w prawdziwym Wordzie ręcznie |
| W-08 | częściowo | K1, K3, K5, K6: `panel-wyniki.spec.ts`. K2, K7–K9: `index.test.ts` silnika; K2 w prawdziwym Wordzie ręcznie. K4 (wynik po ponownym otwarciu Worda) plan przypisuje do #15 |
| W-03 | spełnione na atrapie | Pozostałe K5: `panel-wyniki.spec.ts`. K2 w prawdziwym Wordzie ręcznie |
| W-04 | częściowo | K1, K2: `panel-wyniki.spec.ts`, `sprawdzenia.test.ts`. K4: `sprawdzenia.test.ts`, `sprawdzenia.sql`. K7: `listy.test.ts`. K3 i K6 w #16 |
| W-05 | spełnione | Pozostałe K8: `panel-wyniki.spec.ts` |
| W-14 | częściowo | K1 obejmuje nowe tabele: `rls.sql`, `sprawdzenia.sql`. K3: `gitleaks git`, 104 commity, bez wycieków. K2 w #16 |

Kryteria oznaczone numerem zadania plan przypisuje do kamienia 4 (`docs/06-zadania/zadania.yaml`), dlatego nie są zgłoszeniami.

## Zgłoszenia

| Issue | Waga | Przyczyna | Opis |
|---|---|---|---|
| brak | | | |

## Drobne uwagi

- brak

## Przyczyny

| Źródło | Wymaganie | Kod | Test | Design | Bez przyczyny |
|---|---|---|---|---|---|
| QA M3 | 0 | 0 | 0 | 0 | 0 |

## Werdykt

PASS: scenariusze O-5 i O-6 przechodzą w obu przeglądarkach na liście przykładowej, bez błędów krytycznych i istotnych. Wynik nie potwierdza działania w prawdziwym Wordzie ani jakości prawdziwej listy właściciela. Oba sprawdzenia są potrzebne przed odbiorem.
