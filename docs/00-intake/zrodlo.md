# Zlecenie: anonimizacja i niedokończone miejsca

Zlecono (UTC): 2026-12-31T17:27Z. Projekt `redacta`, tryb M, cykl M4-anonimizacja.

## Polecenie właściciela

> nowe zlecenie dla redacta: anonimizacja i niedokończone miejsca według paczki redacta-anonimizacja, karty W-09, W-16 i W-17. Najpierw załóż nowy cykl, potem przyjmij materiały ze skrzynki. Karty są zatwierdzone. Zacznij od porównania sposobów wykrywania danych i zatrzymaj się na moją decyzję, czy dodajemy model. Bez oceny AI.

Start prac: właściciel 2026-12-31, „scal, i rozpocznij dalsze prace”.

Karty 16 i 17 z paczki mają w repozytorium numery W-26 i W-27, bo W-16 i W-17 zajęły karty cyklu M2.

## Skrót paczki

Użytkownik anonimizuje dokument w Wordzie bez wysyłania go poza komputer. Dostaje kopię do pracy z AI, którą można odwrócić, albo kopię do publikacji.

Kolejność z paczki:

1. Porównanie wykrywania: same reguły, sam model i oba razem, na fikcyjnych tekstach, bez zmian w aplikacji (#115).
2. Decyzja właściciela o modelu.
3. Silnik wykrywania.
4. Lista danych do ukrycia.
5. Kopia do pracy z AI i kopia do publikacji, z kontrolą zapisanego pliku.
6. Przywrócenie danych.
7. Niedokończone miejsca.

Czego nie robić: nie obiecywać pełnej anonimizacji, nie pokazywać przycisku „Oceń zapisy z AI”, nie używać prawdziwych dokumentów klientów w testach, nie dodawać do repozytorium treści list ani punktów przeglądu.

Cudzy kod: reguły Let It Be 0.8.0 (Apache 2.0, MateMatic Solutions) z repozytorium `matematicsolutions/awesome-matematic-skills-pl`, commit `e52a368`; `redline-docx-pl` (MIT) tylko jako wzorce do W-27. Zachować licencje i autorów, oznaczyć zmienione pliki, pokazać licencje w aplikacji.

Materiały: karty w `funkcje/`, wybrane plansze w `zrodla/anonimizacja/`.
