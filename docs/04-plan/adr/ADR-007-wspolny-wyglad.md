# ADR-007: Wspólny wygląd i czcionki

Status: proponowana
Data: 2026-12-30

## Kontekst

Trzy aplikacje (Astro, React, React z Fluent UI) mają dziś osobne style i inny odcień zieleni. Nowy projekt wymaga jednego wyglądu (W-16, W-17, W-20, W-21) i braku połączeń z cudzymi serwerami (W-25/K3).

## Decyzja

- Nowy pakiet `packages/wyglad` trzyma zmienne CSS (kolory, pismo, odstępy, promienie), wspólne klasy podstawowe (przycisk, pole, odnośnik, tabela, komunikat, fokus) i te same wartości w TypeScript dla motywu Fluent UI.
- Kolory: nagłówki, etykiety, odnośniki i główny przycisk `#163B1D`, treść ciągła `#142217`, opisy `#46574A` (jak na planszach), zieleń `#86AA79`, jasne tło `#E9F0E5`, linie `#C9D5C4`, obramowanie pól `#163B1D`, błąd `#A3271F`, fokus: żółta obwódka `#E9B824` 3 px przy elemencie i na zewnątrz ciemna `#163B1D` 2 px, bo sama żółta ma na bieli za mały kontrast. Zieleń `#86AA79` nie jest kolorem tekstu na białym.
- Czcionki Wix Madefor Display i Text jako pliki WOFF2 z pakietów npm `@fontsource-variable` na licencji OFL, z polskimi znakami, serwowane z Redacty. Plik licencji idzie razem z nimi.
- Fluent UI zostaje w panelu Worda: zmienia się motyw i style, nie biblioteka.
- Test pilnuje kontrastu par kolorów (tekst 4,5 do 1, fokus i obramowania pól 3 do 1), a test E2E braku połączeń z innymi serwerami (wyjątek: Office.js).

## Rozważane opcje

1. Wspólny pakiet zmiennych i klas (wybrana): jeden punkt zmiany, bez przepisywania ekranów.
2. Tailwind: wymaga przepisania wszystkich ekranów.
3. Osobne style w każdej aplikacji: szybki start, potem rozjazd wyglądu.

## Konsekwencje

Zmiana koloru dotyczy trzech aplikacji naraz. Zadania ekranów zaczynają się po zadaniu z pakietem. Komponenty React nie są wspólne z Astro, wspólne są tylko klasy i zmienne.
