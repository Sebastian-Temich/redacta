# Raport QA: 5 Nowy wygląd

Data: 2026-12-30T06:54Z
Commit: cd1c01d

## Zakres

- Kamień 5, zamknięte zadania: #49, #50, #51, #52, #53, #54 (nowy wygląd serwisu, panelu Worda i panelu ISKT) oraz #68 (stabilność lokalnego API i testów). Pominiętych brak.
- Przepływ: rejestracja w serwisie → logowanie w panelu Worda → sprawdzenie umowy → raport, z kontrolą wspólnego pisma i kolorów.
- Scenariusze odbioru: O-11, O-12, O-13.
- Przegląd wzrokowy: zrzuty ekranów serwisu, panelu Worda i panelu ISKT porównane z planszami z paczki v10. Obejrzane wszystkie ekrany w wersji komputerowej, a w wersji na telefon strona główna, rejestracja, konto i poradnik o umowie powierzenia. Pozostałe wersje na telefon sprawdza tylko automat.
- **Poza tym raportem:** prawdziwy Word, przeglądarki na Macu i Windowsie oraz ocena treści prawnej poradników.

## Wyniki testów

CI w PR #73, przebieg 52697152404, commit `cfe2a03` (testowany `main` i test QA).

| Obszar | Wynik | Uwagi |
|---|---|---|
| E2E chromium | pass 102/102 | job `e2e`, dwie części |
| E2E webkit | pass 102/102 | job `e2e`, dwie części; bez powtórek |
| Integracja | pass | W liczbach wyżej: prawdziwe API, Supabase Auth, baza i skrzynka pocztowa w CI |
| Testy QA (`e2e/qa/`) | pass | nowy `M5-jeden-wyglad.spec.ts` (O-12) oraz testy kamieni 1–4 |
| Testy jednostkowe i API | pass 1217/1217 | job `test` |
| Baza (pgTAP) | pominięty | PR nie zmienia `supabase/` |
| Staging, Lighthouse | nie dotyczy | projekt działa lokalnie, `staging_url` jest pusty |

Dwa wcześniejsze przebiegi tego PR były celowo czerwone: tymczasowy test zapisywał zrzuty ekranów i kończył się błędem, żeby CI je zachowało. Test został usunięty.

## Scenariusze odbioru

| Scenariusz | Wynik | Co sprawdza test |
|---|---|---|
| O-11 | pass | `strona-glowna.spec.ts`, `poradniki.spec.ts`: przejście ze strony głównej do pięciu poradników i logowania, także przy 390 px, bez martwych odnośników i bez wychodzenia poza ekran |
| O-12 | pass | `M5-jeden-wyglad.spec.ts`: konto, logowanie w panelu, sprawdzenie i raport działają, a pismo i kolory są wspólne. Na atrapie Worda |
| O-13 | pass | `iskt-klienci.spec.ts`: szukanie po nazwie i stanie pokazuje tylko pasujących klientów |

## Zgodność z wymaganiami

| Wymaganie | Wynik | Dowód |
|---|---|---|
| W-16 | częściowo | K1, K2, K5: `poradniki.spec.ts`, `strona-glowna.spec.ts`; K3, K4: testy zbudowanej strony. W przykładowej umowie brakuje trzech spacji (QA-M5-1) |
| W-17 | częściowo | K1–K4: `serwis-konto.spec.ts`, `zbudowane.test.ts`. Tekst kroku 2 na `/rejestracja` jest inny niż na planszy (QA-M5-1) |
| W-20 | częściowo | K1–K4: `panel-raport.spec.ts`, `panel-start.spec.ts`, `App.test.tsx`, `wyniki.test.tsx`. Nagłówek nachodzi na proponowany zapis (QA-M5-1). Prawdziwy Word ręcznie |
| W-21 | częściowo | K1–K4: `iskt-klienci.spec.ts`, `klienci.test.tsx`. Data w dzienniku łamie się w środku roku (QA-M5-1) |
| W-25 | spełnione | K1, K2: `dostepnosc.spec.ts` ze wspólną kontrolą wyglądu; K4, K5: testy zbudowanej strony; K3: `dostepnosc.spec.ts`, każdy ekran serwisu i panelu ISKT bez cudzych serwerów |

## Zgłoszenia

| Issue | Waga | Przyczyna | Opis |
|---|---|---|---|
| QA-M5-1 | 🟡 | kod | W panelu Worda nagłówek „Proponowany zapis” nachodzi na pierwszy wiersz zapisu. Kroki: sprawdź umowę z brakami, otwórz „Prawo do audytu”, okno 380 px. To samo zgłoszenie obejmuje cztery drobniejsze poprawki: różne szerokości kart list na starcie panelu, tekst kroku 2 na `/rejestracja`, łamanie daty w dzienniku ISKT i trzy brakujące spacje w przykładowej umowie na stronie głównej |

## Drobne uwagi

- (przyczyna: test) Automatyczna kontrola wyglądu nie wykrywa tekstów, które nachodzą na siebie. Rozszerzenie tej kontroli jest kryterium QA-M5-1.
- (bez przyczyny) Na zrzutach z CI (Linux) małe nagłówki mają bardzo wąskie odstępy między słowami, a kreska w „Ź” i „Ś” jest przesunięta. Na planszach tego nie ma. Prawdopodobnie to sposób rysowania liter na Linuksie, ale nie zostało to sprawdzone. Do obejrzenia na Macu: `/regulamin` i dół dowolnego poradnika.

## Przyczyny

| Źródło | Wymaganie | Kod | Test | Design | Bez przyczyny |
|---|---|---|---|---|---|
| QA M5 | 0 | 1 | 1 | 0 | 1 |

## Werdykt

FAIL: scenariusze O-11, O-12 i O-13 przechodzą w obu przeglądarkach, ale jest jeden błąd istotny (QA-M5-1).
