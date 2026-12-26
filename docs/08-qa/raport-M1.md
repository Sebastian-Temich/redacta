# Raport QA: 1 Szkielet i próba w Wordzie

Data: 2026-12-26T23:01Z
Commit: 4d4b47b

## Zakres

- Kamień 1, zamknięte zadania: #5 Szkielet repo z lokalnym HTTPS, bazą, testami i CI; #6 Próba możliwości Worda. Pominiętych brak.
- Przepływy: karta Redacta → Próba → komplet 12 prób → tabela; kopia z etykietami → drugie okno → przywrócenie danych; ponowne otwarcie panelu → zachowane wyniki.
- Scenariusz odbioru: O-1, tutaj na atrapie Worda. Krok w prawdziwym Wordzie wykonuje właściciel według `docs/07-realizacja/proba-word.md`.
- Poza kodem aplikacji QA zmieniło atrapę `e2e/atrapy/office.js` (patrz „Drobne uwagi”).

## Wyniki testów

CI w PR #22, przebieg 52022749382, commit `d459313` (testowany `main` i testy QA).

| Obszar | Wynik | Uwagi |
|---|---|---|
| E2E chromium | pass 18/18 | job `e2e`, `pnpm test:e2e` |
| E2E webkit | pass 18/18 | job `e2e`; brak testów niestabilnych |
| Integracja | pass | W liczbach wyżej: API przez HTTPS z lokalnej funkcji Supabase, skrzynka pocztowa, ścieżki Supabase niedostępne przez adres aplikacji |
| Testy QA (`e2e/qa/`) | pass 2/2 w każdej przeglądarce | `M1-proba-calosc.spec.ts`; pierwszy przebieg (52022053251) czerwony przez błąd atrapy, poprawiony |
| Testy jednostkowe | pass 150/150 | job `test` |
| Staging, Lighthouse | nie dotyczy | projekt działa lokalnie, `staging_url` jest pusty |

## Zgodność z wymaganiami

| Wymaganie | Wynik | Dowód |
|---|---|---|
| W-01/K1 | częściowo | Tabela z wersją, systemem i środowiskami działa na atrapie (`M1-proba-calosc.spec.ts`). Wyniki z prawdziwego Worda daje próba właściciela |
| W-01/K2 | częściowo | Umowa 60 stron: czas i pominięte części w tabeli. Czas prawdziwego Worda nieznany do próby |
| W-01/K3 | częściowo | Na atrapie każda czynność działa i zostawia umowę bez zmian; brak podkreśleń daje kod i zamiennik. Prawdziwy Word: próba właściciela |
| W-01/K4 | częściowo | PDF, kopia, przywrócenie i sesja trafiają do tabeli na atrapie. Prawdziwy Word: próba właściciela |
| W-01/K5 | niespełnione | Decyzja właściciela po próbie. Start kamienia 2 bez czekania na nią zatwierdził właściciel (`decyzje.md`) |
| W-14/K3 | spełnione | Joby `gitleaks` i `check-dod` (kontrola danych) zielone; lokalny `gitleaks git`: 54 commity, bez wycieków |

Braki w W-01 to zaplanowany krok ręczny, a nie błąd wykonania, dlatego nie są zgłoszeniami. W-01 nie jest zamknięte, dopóki tabela w `proba-word.md` jest pusta.

## Zgłoszenia

| Issue | Waga | Przyczyna | Opis |
|---|---|---|---|
| brak | | | |

## Drobne uwagi

- (przyczyna: test) Atrapa `e2e/atrapy/office.js` nie przesuwała znalezionych miejsc po zmianie tekstu, więc kilka etykiet w jednym akapicie przywracała błędnie. Poprawione w PR #22. Czy prawdziwy Word zachowuje się jak poprawiona atrapa, pokaże próba nr 11.

## Przyczyny

| Źródło | Wymaganie | Kod | Test | Design | Bez przyczyny |
|---|---|---|---|---|---|
| QA M1 | 0 | 0 | 1 | 0 | 0 |

## Werdykt

PASS: brak błędów krytycznych i istotnych w tym, co da się sprawdzić bez prawdziwego Worda. Wynik nie potwierdza działania w prawdziwym Wordzie; to pokaże próba właściciela.
