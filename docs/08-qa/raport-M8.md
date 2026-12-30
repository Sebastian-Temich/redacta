# Raport QA: 8 Sprawdź dokument

Data: 2026-12-30T22:00Z
Commit: 0a95134

## Zakres

- Kamień 8, zamknięte zadania: #93 (silnik i kontrakt), #94 (baza i API), #95 (panel ISKT), #96 (wczytanie listy z pliku), #97 (wybór i wynik w Wordzie), #98 (raport), #99 (dokumentacja). Pominiętych brak.
- Przepływ między funkcjami: dwa pliki spoza repo → szkice → testy i publikacja w panelu ISKT → rozpoznanie dokumentu w Wordzie → wynik w dwóch częściach → raport → licznik na koncie.
- Scenariusze odbioru: O-19–O-25.
- **Poza tym raportem:** prawdziwy Word i lokalna baza właściciela. Komend z `docs/wydanie/techniczna/pokaz.md` nikt jeszcze nie wykonał na iMacu.

## Wyniki testów

CI w PR #107, przebieg 52848963102, commit `17917e2` (testowany `main` i nowy test QA). Zielony bez ponawiania.

| Obszar | Wynik | Uwagi |
|---|---|---|
| E2E chromium | pass 117/117 | job `e2e`, dwie części (40 i 77) |
| E2E webkit | pass 117/117 | job `e2e`, dwie części (40 i 77) |
| Integracja | pass | W liczbach wyżej: prawdziwe API, Supabase Auth, baza i skrzynka pocztowa w CI |
| Testy QA (`e2e/qa/`) | pass | nowy `M8-sprawdz-dokument.spec.ts` i testy kamieni 1–6 |
| Testy jednostkowe i API | pass 1683/1683 | job `test` |
| Obciążenie API | pass | 307 zapytań, najdłuższe 1159 ms (chromium) i 1361 ms (webkit), limit 5 s |
| Baza (pgTAP) | pominięty | PR nie zmienia `supabase/`; job `baza` był zielony w PR zadań, które ją zmieniały |
| Próba na dokumentach prywatnych | pass 8/8 | poza CI, wynik przy W-18/K1 |
| Staging, Lighthouse | nie dotyczy | projekt działa lokalnie, `staging_url` jest pusty |

Niestabilność: w przebiegach zadań tego kamienia były cztery czerwone testy przez opóźnione zapytania (QA-M8-1). W przebiegu tego raportu się nie powtórzyły.

## Scenariusze odbioru

| Scenariusz | Wynik | Co sprawdza test |
|---|---|---|
| O-19 | pass | `M8-sprawdz-dokument.spec.ts`: `--sprawdz` bez zapisu, zła kolejność plików, dwa szkice, ponowienie bez dubli, testy i publikacja. `iskt-listy.spec.ts`: przegląd jest pierwszy, drugiego nie da się założyć |
| O-20 | pass | `M8-sprawdz-dokument.spec.ts` i `panel-wyniki.spec.ts`: zaznaczone „Szczegółowo”, dwie części bez powtórzeń |
| O-21 | pass | `panel-start.spec.ts`: umowa serwisowa ze wzmianką zostaje przy „Ogólnie” |
| O-22 | pass | `panel-wyniki.spec.ts`: „Przegląd ogólny nic nie wskazał”, bez pustego zapisu |
| O-23 | pass | `panel-wyniki.spec.ts`: fragment przy „Zwróć uwagę” i przejście do niego w atrapie Worda |
| O-24 | pass | `M8-sprawdz-dokument.spec.ts`: dwa wiersze, jedno sprawdzenie, licznik 1. `panel-wyniki.spec.ts`: po powrocie obie części |
| O-25 | pass | `panel-raport.spec.ts`: PDF i dokument Worda w dwóch częściach z wersjami i stanem prawnym |

Te same scenariusze właściciel przechodzi jeszcze w prawdziwym Wordzie przed odbiorem.

## Zgodność z wymaganiami

| Wymaganie | Wynik | Dowód |
|---|---|---|
| W-18 | spełnione, część do próby w Wordzie | K1: próba na iMacu poza CI, na plikach do wczytania: rodzaj 8/8, sygnały 8/8, punkty 7/7 (jeden dokument sprawdza tylko rodzaj i sygnały). K2, K13, K14: `panel-start.spec.ts`. K3–K7, K10, K12, K15: `panel-wyniki.spec.ts`. K8: `teksty.test.ts` (nazwa przycisku na wstążce: „Drobne uwagi”). K9: `panel-raport.spec.ts`. K11: `rozpoznanie.test.ts`; czas w prawdziwym Wordzie sprawdza właściciel |
| W-19 | spełnione | K1–K2, K5–K7: `przeglad.test.ts` i testy bazy. K3, K4, K10, K11: `iskt-listy.spec.ts`. K8, K9: `dodaj.test.ts` (także na prawdziwej bazie w jobie `baza`) i `M8-sprawdz-dokument.spec.ts` |

Sekrety: `gitleaks` w CI zielony. Treści prawdziwego przeglądu nie ma w repo; testy używają zmyślonych punktów.

## Zgłoszenia

| Issue | Waga | Przyczyna | Opis |
|---|---|---|---|
| QA-M8-1 | 🟡 | test | Pojedyncze zapytania do lokalnego API stoją ponad 5 s. Cztery czerwone testy w przebiegach 52830022507, 52830278859 (próba 1, dwa testy) i 52836315723 (próba 1); ponowienie było zielone. W trzech przypadkach log funkcji nie ma śladu następnego zapytania, w czwartym zapis się wykonał, ale odpowiedź nie wyszła. Wskazuje to na warstwę wokół funkcji, a nie na trasy API. Przyczyna nieustalona, na życzenie nie da się tego powtórzyć. Właściciel może to samo zobaczyć lokalnie jako kilkusekundowe czekanie |

## Drobne uwagi

- (przyczyna: wymaganie) Przycisk na wstążce Worda nazywa się „Sprawdź zgodność” (`apps/panel/manifest/redacta.xml`), a karta W-18 każe unikać słowa o zgodności i używa „Sprawdź dokument”. Zmiana nazwy czeka na decyzję właściciela.
- (przyczyna: test) Część 1 testów w webkit trwała 9 min przy limicie 11 min, a w chromium 5,3 min. Przed kolejnym kamieniem trzeba wyrównać podział albo dodać trzecią część.

## Przyczyny

| Źródło | Wymaganie | Kod | Test | Design | Bez przyczyny |
|---|---|---|---|---|---|
| QA M8 | 1 | 0 | 2 | 0 | 0 |

## Werdykt

FAIL: O-19–O-25 przechodzą w obu przeglądarkach, a W-18 i W-19 są spełnione w zakresie testów automatycznych, ale jest jeden błąd istotny: QA-M8-1.
