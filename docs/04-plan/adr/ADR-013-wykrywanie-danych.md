# ADR-013: Wykrywanie danych samymi regułami

Status: proponowana
Data: 2027-01-02

## Kontekst

Redacta ma znaleźć w dokumencie osoby, firmy, adresy i numery bez wysyłania tekstu (W-09, W-26). Porównanie #115 na 24 fikcyjnych umowach pokazało, że same reguły pomijają 54 ze 124 osób (44%), a z modelem żadnej. Właściciel zdecydował 2027-01-02, że pierwsza wersja działa na razie bez modelu. Karta wymaga pominięcia najwyżej 10% osób (Z5, W-09/K8).

W 43 z 44 częściowych trafień reguły ukryły nazwisko, a zostawiły imię albo inicjał. To da się poprawić bez modelu.

## Decyzja

- `packages/anonimizacja` to czysty TypeScript bez Worda, sieci i magazynu. Dostaje tekst, oddaje pozycje w oryginalnym tekście, rodzaj, wartość i oznaczenie „do sprawdzenia”.
- Podstawą są reguły Let It Be 0.8.0 (MateMatic, Apache 2.0, commit `e52a368`). Przenosimy tylko `regex`, `checksums`, `gazetteers`, `propaguj` i `detect`. W pakiecie są licencja, autorzy i lista zmian, a w panelu informacja o licencjach.
- Reguły poprawiamy na tekstach już użytych w #115: zestawach 1–5 i 24 umowach. Zakres: imię i inicjał przy znalezionym nazwisku, kolejność „Nazwisko Imię”, więcej imion, nazwiska wieloczłonowe, telefony stacjonarne, nazwy gmin, szkół i innych jednostek publicznych.
- Poprawione reguły mierzymy raz na co najmniej 20 nowych fikcyjnych umowach, które powstają bez wglądu w reguły. Worker dostaje je dopiero po zapisaniu reguł w repozytorium. Zasady liczenia są takie jak w #115.
- **Próg 10% zostaje.** Gdy wynik go nie spełni, worker podaje go bez dalszego poprawiania, a właściciel przed odbiorem wybiera: wyższy próg, kolejną rundę reguł z nowymi umowami albo model. Prace nad ekranami i kopią na to nie czekają.
- Ekran zawsze mówi, że lista może być niepełna: „Znaleźliśmy numery i część nazwisk, firm oraz adresów. Sprawdź tekst i dodaj to, co pominęliśmy.” Kopia wymaga potwierdzenia listy.
- Różne formy nazwiska pakiet łączy w jedną osobę tylko wtedy, gdy zgadzają się imię i nazwisko. Samo nazwisko dołącza, gdy pasuje do jednej osoby. Resztę łączy użytkownik.

### Kryteria karty przy samych regułach

| Kryterium | Jak je spełniamy |
|---|---|
| W-09/K10 (model się nie załadował) | Stan bez modelu jest stały: komunikat wyżej jest widoczny zawsze, a wynik nie wygląda na pełny |
| W-09/K12 (umowa 60-stronicowa) | Próba w Wordzie mierzy same reguły |
| W-09/K13 (porównanie) | Spełnione w #115 |
| W-09/K15 (licencje) | Autor i licencja reguł; modelu nie ma w aplikacji |
| W-09/K3, K4, K6 | Poza cyklem, czekają na ocenę AI (W-10) |

## Rozważane opcje

1. Same reguły, poprawione i zmierzone na nowo (wybrana przez właściciela na razie): bez pobierania i czekania, ale więcej pominięć.
2. Reguły i model: najmniej pominięć; około 144 MB pobrania, około 700 MB pamięci i ponad 2,5 minuty na 60 stron na iMacu. Wyniki i pomiar zostają w repozytorium, więc można do tego wrócić.
3. Obniżenie wymagań bez poprawy reguł: osoba zostawała w 23 z 24 umów.

## Konsekwencje

- Użytkownik częściej dodaje dane ręcznie. Jakość kopii zależy od tego, czy przeczyta tekst.
- Nowe umowy też można użyć tylko raz jako niezależny sprawdzian.
- Każda pozycja ma pole `zrodlo` (reguła albo użytkownik). Model można później dodać jako trzecie źródło, bez przebudowy ekranów.

Minimalne dowody: testy W-09/K1, K7, K11 i K14, przeliczenie pozycji z NFC na oryginalny tekst, raport z pomiaru przed poprawkami i po nich, czas dla umowy 60-stronicowej.
