---
etap: 08-qa
status: in-progress
iteracja: 0
akceptacja_wlasciciela: false
---

# DoD: QA zbiorcze

## Dokumentacja

- [x] Raport QA powstał dla każdego kamienia milowego
  Kamień 1: `raport-M1.md`. Kamień 2: `raport-M2.md`. Kamień 3: `raport-M3.md`. Kamień 4: `raport-M4.md`.

## Funkcjonalność

- [x] Testy E2E przechodzą (chromium + webkit)
  Kamień 1: 18/18 w każdej przeglądarce. Kamień 2: 39/39. Kamień 3: 49/49. Kamień 4: 65/65.
- [x] Integracja i zgodność z wymaganiami są sprawdzone
  Kamień 1: sprawdzone na atrapie Worda; prawdziwy Word czeka na próbę właściciela.
  Kamień 2: O-2, O-3 i O-4 sprawdzone przez trzy aplikacje na atrapie Worda.
  Kamień 3: O-5 i O-6 sprawdzone na liście przykładowej; prawdziwa lista i umowy czekają na właściciela.
  Kamień 4: O-7, O-8, O-9 i klawiatura z O-10 sprawdzone na atrapie Worda.
  Zostaje do odbioru: prawdziwy Word (W-01, W-15/K3), osoba spoza zespołu (O-10), prawdziwa lista i umowy.
- [x] Błędy z QA są issue i zostały zamknięte
  Kamienie 1–4: brak błędów krytycznych i istotnych, więc nie było issue do założenia.

## Checklisty jakości

- [x] Nie ma otwartych zgłoszeń krytycznych ani istotnych
- [x] Bezpieczeństwo i sekrety są sprawdzone
  Kamienie 1–4: gitleaks i kontrola danych bez uwag. Kamień 2: oddzielenie klientów w bazie i API.
  Kamień 4: treść dokumentu nie trafia do ruchu sieciowego, bazy, logów ani zgłoszeń błędów.

## Checkpoint

- [-] Review etapu (nie dotyczy: raport QA nie ma review etapu, merge po zielonym CI)
