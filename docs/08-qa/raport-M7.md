# Raport QA: 7 Zapisy na start i wydanie

Data: 2026-12-30T08:50Z
Commit: c5fe7de

## Zakres

- Kamień 7, zamknięte zadania: #59 (zapis na listę oczekujących), #60 (dokumentacja wydania i scenariusz pokazu). Pominiętych brak.
- Domknięte błędy z wcześniejszych QA: #74 (QA-M5-1), #78 (QA-M6-1), #79 (QA-M6-2).
- Przepływy: strona → zapis → poczta → potwierdzenie → panel ISKT → wypisanie; demo → koniec demo w Wordzie → „Powiadom mnie” → konto → usunięcie konta.
- Scenariusze odbioru: O-17. O-18 (pokaz bez pomocy) przechodzi właściciel.
- Przegląd wzrokowy: zrzuty formularza, stron potwierdzenia i wypisania, konta, końca demo w Wordzie, okien panelu ISKT, danych osoby i „Zapisów na start”.
- **Poza tym raportem:** prawdziwy Word, prawdziwa poczta i lokalna baza właściciela. Migracje kamieni 6 i 7 oraz klucz właściciel dodaje według `docs/wydanie/techniczna/pokaz.md`. Kroków z kluczem nikt jeszcze nie wykonał na tej bazie.

## Wyniki testów

CI w PR #83, przebieg 52714333369, commit `74ab855` (testowany `main` i tymczasowy test zrzutów).

| Obszar | Wynik | Uwagi |
|---|---|---|
| E2E chromium | pass 107/107 | job `e2e`, dwie części |
| E2E webkit | pass 107/107 | job `e2e`, dwie części |
| Integracja | pass | W liczbach wyżej: prawdziwe API, Supabase Auth, baza i skrzynka pocztowa w CI |
| Testy QA (`e2e/qa/`) | pass | testy kamieni 1–6; nowych nie ma, bo O-17 w całości sprawdza `e2e/zapisy.spec.ts` |
| Testy jednostkowe i API | pass 1394/1394 | job `test` |
| Baza (pgTAP) | pominięty | PR nie zmienia `supabase/`; testy bazy kamienia 7 przeszły w PR #77 (789 testów) |
| Staging, Lighthouse | nie dotyczy | projekt działa lokalnie, `staging_url` jest pusty |

Liczby nie obejmują tymczasowego testu, który robił zrzuty ekranów i celowo kończył się błędem, żeby CI zachowało raport. Dlatego przebiegi 52712388090 i 52714333369 są czerwone w części chromium 2. W pierwszym z nich część zrzutów nie powstała z winy tego testu, bo nie wybrał wymaganego pola „Gdzie użyjesz Redacty?”. Test jest usunięty. PR zawiera teraz same dokumenty, więc CI pomija w nim testy, a dowodem jest przebieg 52714333369.

## Scenariusze odbioru

| Scenariusz | Wynik | Co sprawdza test |
|---|---|---|
| O-17 | pass | Zapis ze strony głównej i pięciu poradników, potwierdzenie linkiem, wpis w panelu ISKT ze stroną, wypisanie i brak danych w bazie |
| O-18 | czeka na właściciela | Przejście całego pokazu w prawdziwym Wordzie według `pokaz.md` |

## Zgodność z wymaganiami

| Wymaganie | Wynik | Dowód |
|---|---|---|
| W-22 | spełnione | Brakujące „Powiadom mnie” po końcu demo: `panel-demo.spec.ts` |
| W-23 | spełnione | Okna na środku i układ danych osoby (#78): `iskt-oczekujace.spec.ts`, `iskt-klienci.spec.ts`, zrzuty |
| W-24 | spełnione | K1–K4, K6–K8: `zapisy.spec.ts`; K5 (czyszczenie po 7 dniach i 12 miesiącach): `zapisy.sql`. Założenia Z1–Z3 i tekst zgody czekają na potwierdzenie |

## Zgłoszenia

| Issue | Waga | Przyczyna | Opis |
|---|---|---|---|
| QA-M7-1 | 🟡 | test | Test obciążenia API był raz czerwony (PR #80, przebieg 52709733728, próba 1): jedno zapytanie trwało 4,1 s, a pięć następnych przekroczyło 5 s. Przyczyna nieznana, bo log nie obejmuje bazy, logowania ani maszyny. Nie da się powtórzyć na życzenie: 12 innych uruchomień miało najwyżej 1,4 s. Zadanie dodaje te dane do logu, nie podnosi limitów |

## Drobne uwagi

- (przyczyna: wymaganie) Ekran końca demo w Wordzie mówi „Napiszemy, gdy będzie gotowy”, zanim osoba wybierze „Powiadom mnie”. Tekst jest zgodny z planszą, ale obiecuje wiadomość także tym, którzy się nie zapiszą. Do rozważenia: „Możemy dać Ci znać, gdy będzie gotowy”, jak na koncie.
- (przyczyna: kod) W oknach panelu ISKT odstęp nad tytułem jest większy niż po bokach i na dole.
- (przyczyna: design) Po kliknięciu „Potwierdź zapis” strona pokazuje „Jesteś na liście”, ale obok zostaje instrukcja „Wybierz „Potwierdź zapis”” i zdanie o usunięciu adresu po 7 dniach. Na `/zapis/wypisz` jest podobnie. Planszy dla tych stron nie ma. Do rozważenia: ukryć instrukcję po udanej akcji.

## Przyczyny

| Źródło | Wymaganie | Kod | Test | Design | Bez przyczyny |
|---|---|---|---|---|---|
| QA M7 | 1 | 1 | 1 | 1 | 0 |

## Werdykt

FAIL: O-17 przechodzi w obu przeglądarkach, a błędy z QA kamieni 5 i 6 są naprawione, ale jest jeden błąd istotny w testach: QA-M7-1.
