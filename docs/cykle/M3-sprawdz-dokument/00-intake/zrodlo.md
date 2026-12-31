# Zlecenie: „Sprawdź dokument”

Zlecono (UTC): 2026-12-30T17:33Z. Projekt `redacta`, tryb M, cykl M3-sprawdz-dokument.

## Polecenie właściciela

> nowe zlecenie dla redacta: „Sprawdź dokument” według paczki redacta-sprawdz-dokument, karty W-18 i W-19. Najpierw załóż nowy cykl, potem przyjmij materiały ze skrzynki. Karty i 21 punktów są zatwierdzone. Treść punktów jest w /Users/Shared/sh/stan/redacta-dane/przeglad-ogolny i nie może trafić do repozytorium. Bez anonimizacji i oceny AI.

Uzupełnienie właściciela z tego samego dnia: w następnych wersjach dojdą kolejne rodzaje dokumentów, np. umowa najmu. Użytkownik wybiera „sprawdź ogólnie” albo „sprawdź szczegółowo”, a przy szczegółowym wskazuje, jaki dokument chce przeanalizować.

## Skrót paczki

Użytkownik otwiera dowolny dokument, wybiera „Sprawdź dokument” i dostaje jeden wynik: przegląd ogólny, a przy umowie z własną listą także listę szczegółową. Bez oceny AI.

| Miejsce | Zmiana |
|---|---|
| `packages/kontrakt` | rodzaj listy, rodzaj i warunek punktu, sygnały, frazy rozpoznania, punkty zastąpione, grupa sprawdzeń |
| `packages/silnik` | rozpoznanie rodzaju, sygnały, wybór punktów do pokazania; samo szukanie fraz bez zmian |
| `apps/panel` | start, wynik w dwóch częściach, punkt „Zwróć uwagę”, raport |
| `supabase` | przegląd ogólny w każdej licencji, grupa sprawdzeń, liczenie na koncie, historia |
| `apps/iskt` | nowe pola w edytorze i wynik rozpoznania w testach |

Czego nie robić: nie dodawać do repozytorium treści przeglądu ani innych list (ADR-004), nie używać prawdziwych dokumentów klientów w testach, nie zaczynać oceny AI ani anonimizacji, nie pokazywać przycisku „Oceń zapisy z AI”.

Materiały z paczki: karty w `funkcje/`, wybrane plansze i przykład pól w `zrodla/sprawdz-dokument/`.
