# Raport QA: 6 Typy klientów i demo

Data: 2026-12-30T07:20Z
Commit: 1357177

## Zakres

- Kamień 6, zamknięte zadania: #55 (typy klientów, demo i prośby w bazie), #56 (wybór dostępu i demo w serwisie), #57 (oczekujące i typy klientów w panelu ISKT), #58 (limit demo w panelu Worda). Pominiętych brak.
- Przepływy: rejestracja → demo → Word → koniec demo; rejestracja → prośba → panel ISKT → konto i Word.
- Scenariusze odbioru: O-14, O-15, O-16.
- Przegląd wzrokowy: zrzuty wyboru dostępu, konta, panelu Worda w demo i panelu ISKT, porównane z planszami z paczki v10, a tam, gdzie planszy nie ma, z układem podobnych ekranów.
- **Poza tym raportem:** prawdziwy Word, prawdziwa poczta, lokalna baza właściciela (migracje kamienia 6 nie są w niej jeszcze zastosowane) i przycisk „Powiadom mnie” po zakończeniu demo (kamień 7, #59).

## Wyniki testów

CI w PR #75, przebieg 52701188210, commit `b515784` (testowany `main` i test QA).

| Obszar | Wynik | Uwagi |
|---|---|---|
| E2E chromium | pass 105/105 | job `e2e`, dwie części |
| E2E webkit | pass 105/105 | job `e2e`, dwie części |
| Integracja | pass | W liczbach wyżej: prawdziwe API, Supabase Auth, baza i skrzynka pocztowa w CI |
| Testy QA (`e2e/qa/`) | pass | nowy `M6-demo-i-oczekujace.spec.ts` oraz testy kamieni 1–5 |
| Testy jednostkowe i API | pass 1291/1291 | job `test` |
| Baza (pgTAP) | pominięty | PR nie zmienia `supabase/`; testy bazy kamienia 6 przeszły w PR zadań |
| Staging, Lighthouse | nie dotyczy | projekt działa lokalnie, `staging_url` jest pusty |

Pierwszy przebieg tego PR (52699874034) był czerwony z dwóch powodów. Tymczasowy test zrzutów ekranów kończył się celowym błędem i został usunięty. O-14 padł w webkit z winy testu: liczył pola zgód, zanim strona się wczytała, i żadnego nie zaznaczył. Test zaznacza teraz każdą zgodę po nazwie. Aplikacja zachowała się poprawnie, bo bez zgód nie włączyła demo.

W drugim przebiegu część webkit 1 zawisła na instalacji przeglądarki, zanim ruszył pierwszy test. Przebieg został anulowany i ponowiono tylko tę część (QA-M6-2).

## Scenariusze odbioru

| Scenariusz | Wynik | Co sprawdza test |
|---|---|---|
| O-14 | pass | Nowe konto, „Dla siebie”, pięć sprawdzeń, szósta próba pokazuje koniec demo, a ostatni raport da się zapisać. Na atrapie Worda |
| O-15 | pass | Prośba z formularza, przypisanie do nowej organizacji z demo na 14 dni, osoba wchodzi do panelu Worda. Na atrapie Worda |
| O-16 | pass | Odmowa widoczna na koncie, potem demo; filtr „Osoba indywidualna” pokazuje tylko osoby |

## Zgodność z wymaganiami

| Wymaganie | Wynik | Dowód |
|---|---|---|
| W-22 | spełnione | K1, K2, K7: `dostep-demo.spec.ts`; K3: `rownoczesnosc_demo.sql`, `sprawdzenia.test.ts`; K4, K5: `panel-demo.spec.ts`; K6: `demo.sql`, `dostep.test.ts`. „Powiadom mnie” z przebiegu dochodzi w #59 |
| W-23 | częściowo | K1, K2, K4, K5, K8: `iskt-oczekujace.spec.ts`; K3: `Oczekujace.test.tsx`, `rownoczesnosc_demo.sql`; K6: `oczekujace.test.ts`; K7: `zapisy.sql`. Okna otwierają się w rogu ekranu, a dane osoby są bez układu (QA-M6-1) |

## Zgłoszenia

| Issue | Waga | Przyczyna | Opis |
|---|---|---|---|
| QA-M6-1 | 🟡 | kod | Okna panelu ISKT otwierają się w lewym górnym rogu i zasłaniają menu. Kroki: „Oczekujące”, „Przypisz do organizacji” albo „Odrzuć”, okno 1440 px. To samo zgłoszenie obejmuje „Dane klienta” osoby indywidualnej, które nie mają stylu |
| QA-M6-2 | 🟡 | test | Instalacja przeglądarki w CI zawiesza się mimo limitu 8 minut i trzeba ręcznie anulować przebieg. Zdarzyło się trzy razy: 52693890630, 52701188210 i 52701797904. Nie dotyczy działania aplikacji |

## Drobne uwagi

- (przyczyna: wymaganie) Po wysłaniu prośby strona konta nadal ma główny przycisk „Poproś o dostęp” i krok „Wyślij prośbę do ISKT”. Karta pozwala wysłać prośbę ponownie, ale osoba może pomyśleć, że pierwsza nie dotarła. Do rozważenia: „Zmień prośbę” jako przycisk drugorzędny.
- (przyczyna: test) `zaznaczZgody` w `e2e/dostep-demo.spec.ts` liczy pola zgód tak samo jak poprawiony test QA. Dziś chronią go wcześniejsze kroki, ale lepiej zaznaczać zgody po nazwie.

## Przyczyny

| Źródło | Wymaganie | Kod | Test | Design | Bez przyczyny |
|---|---|---|---|---|---|
| QA M6 | 1 | 1 | 2 | 0 | 0 |

## Werdykt

FAIL: scenariusze O-14, O-15 i O-16 przechodzą w obu przeglądarkach, ale są dwa błędy istotne: QA-M6-1 w panelu ISKT i QA-M6-2 w CI.
