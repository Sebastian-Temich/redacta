# Metryki

Plik wspólny, aktualizuje orkiestrator. Pomiar poglądowy, służy też do porównań w `sh-dryrun`.

| Zlecenie | Tryb | Czas | Zadania | Iteracje | Eskalacje | Uwagi |
|---|---|---|---|---|---|---|
| #5 Szkielet repo z lokalnym HTTPS, bazą, testami i CI | M | 30min | 1 | 2 | 0 | PR #19 |
| #6 Próba możliwości Worda | M | 38min | 1 | 2 | 0 | PR #20 |

Eskalacje nie liczą pytań workera (`shctl escalate --typ pytanie`): są w „Uwagach” jako „pytania: N”.

## Przyczyny uwag

Zgłoszenia review (wiersz dopisuje `shctl task close`) i QA (wiersz z raportu przepisuje orkiestrator)
według przyczyny: wymaganie, kod, test, design.

| Źródło | Wymaganie | Kod | Test | Design | Bez przyczyny |
|---|---|---|---|---|---|
| review PR #19 (#5 Szkielet repo z lokalnym HTTPS, bazą, testami i CI) | 0 | 6 | 2 | 0 | 0 |
| review PR #20 (#6 Próba możliwości Worda) | 0 | 4 | 0 | 0 | 0 |
| QA M1 | 0 | 0 | 1 | 0 | 0 |
