# ADR-010: Warunki publikacji strony

Status: proponowana
Data: 2026-12-30

## Kontekst

Strona publiczna opisuje anonimizację i ocenę AI, których jeszcze nie ma. Właściciel zdecydował 30 grudnia 2026, że na razie jest bez dopisku. Pokazana klientom w internecie mogłaby wprowadzać w błąd.

## Decyzja

- W tym zleceniu strona działa tylko lokalnie. Nie powstaje wdrożenie, domena ani zadanie CI publikujące stronę.
- Bez ustawionego adresu publicznego każda strona ma `noindex`, a mapa strony nie powstaje. Adres publiczny ustawia dopiero zlecenie publikacji.
- Publikacja wymaga osobnego zlecenia i spełnienia wszystkich warunków: treść zgodna z działającymi funkcjami albo wyraźnie oznaczona, dane kontaktowe ISKT, regulamin i informacja o danych od prawnika, potwierdzona treść prawna poradników, zapisana decyzja właściciela.
- Warunki trafiają do dokumentacji wydania jako lista do sprawdzenia.

Minimalne dowody: test `noindex` i braku mapy bez adresu publicznego, lista warunków w `docs/wydanie/techniczna/`.

## Rozważane opcje

1. Tylko lokalnie i lista warunków (wybrana): zgodne z decyzją właściciela, bez ryzyka dla klientów.
2. Dopisek o funkcjach w przygotowaniu już teraz: właściciel doda go później.
3. Usunięcie opisów z projektu: strona przestałaby odpowiadać zamówionemu wyglądowi.

## Konsekwencje

Stronę można pokazywać na spotkaniu z komentarzem. Przed publikacją potrzebny jest przegląd treści.
