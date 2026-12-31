# Umowy ślepe: zbiór do pomiaru wykrywania danych

24 fikcyjne polskie umowy (`umowa-01.txt` … `umowa-24.txt`). Autor nie znał mierzonych narzędzi ani ich zbiorów uczących.
Osoby, firmy i domeny (`.example`) są zmyślone. Numery są losowe, z poprawną sumą kontrolną; nie sprawdzano ich w rejestrach, więc przypadkowa zbieżność jest możliwa. Miejscowości i organy bywają prawdziwe.

## Format

`{{TYP|tekst dokładnie jak w umowie}}`, bez zagnieżdżania i bez znaku nowej linii w środku. Czysty tekst: usuń pierwszą linię (`# Dane przykładowe…`) i zamień `\{\{([A-Z_]+)\|([^{}|\n]+)\}\}` na `\2`.
Każde wystąpienie danej jest oznaczone osobno.

## Reguły oznaczania

- **OSOBA**: imię i nazwisko, samo nazwisko, samo imię, inicjał z nazwiskiem, liczba mnoga, każda odmiana i kolejność. Tytuły i funkcje (`dr`, `inż.`, `Pani`, `prezes`) zostają poza znacznikiem.
- **FIRMA**: spółki, działalności, fundacje, kluby, a także gminy, powiaty, szkoły, biblioteki i urzędy gminy występujące jako strona albo miejsce związane ze stroną. Obejmuje formę prawną, człon z nazwiskiem i cudzysłów, gdy należy do nazwy. Formy skrócone też są oznaczone.
- **ADRES**: jeden znacznik na cały ciąg (ulica, numer, kod, miejscowość), z `ul.`, `os.`, `pl.`, `skr. poczt.`. Miejscowość przed ulicą wchodzi do znacznika, gdy po ulicy nie ma miejscowości (`Gdańsku, ul. Portowa…`) albo stoi przy niej kod (`Świdniku (21-040), ul.…`).
- **Sama miejscowość** (`zawarta w Toruniu`, `z siedzibą w Kielcach, …`) nie jest oznaczona.
- **PESEL, NIP, REGON, KRS, DOWOD, IBAN, EMAIL, TELEFON**: sama wartość, bez etykiety. Prefiksy `PL` i `+48` należą do wartości. Numer wewnętrzny (`wew. 31`) nie.
- **`…_ZLY`**: numer z celowo złą sumą kontrolną: umowa-05 PESEL, umowa-08 NIP, umowa-13 IBAN, umowa-20 DOWOD.
- **NIE**: 3–6 przykładów na umowę, których ukrywać nie wolno. To próbka: inne kwoty, daty i określenia stron bez znacznika też nie są danymi do ukrycia.

## Niejasności

Przy ocenie najlepiej liczyć je osobno albo pomijać:

1. Sama miejscowość bywa częścią adresu lub nazwy strony. Ukrycie jej nie powinno być traktowane jak zwykły fałszywy alarm.
2. Daty urodzenia (umowa-07, 15, 24) i numer działki (umowa-20) nie mają typu, więc są bez znacznika.
3. `Gmina`, `Szkoła`, `Biuro`, `Żłobek` jako określenie strony jest bez znacznika, a pełna lub skrócona nazwa własna to FIRMA.
4. Wójt i Burmistrz to funkcje. `Urząd Gminy X` w treści to FIRMA, a sądy, ZUS, urząd skarbowy, Inspekcja Transportu Drogowego to organy (NIE albo bez znacznika).
5. Nazwisko przedsiębiorcy użyte samodzielnie to OSOBA, w nazwie działalności to część FIRMY (umowa-06, 10, 11, 14, 17).
6. NIE zawiera czasem miejscowość (nazwa sądu, tytuł zadania lub wystawy).
7. PESEL, NIP i dowód z typem `_ZLY` nadal wyglądają jak dane osobowe. O tym, czy ich pominięcie jest błędem, decyduje prowadzący pomiar.

## Liczba znaczników

| Plik | OSOBA | FIRMA | ADRES | PESEL | NIP | REGON | KRS | DOWOD | IBAN | EMAIL | TELEFON | NIE | *_ZLY | słów |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| umowa-01.txt | 12 | 5 | 3 | 0 | 2 | 2 | 1 | 0 | 0 | 3 | 2 | 6 | 0 | 465 |
| umowa-02.txt | 11 | 0 | 4 | 3 | 0 | 0 | 0 | 2 | 1 | 1 | 3 | 6 | 0 | 430 |
| umowa-03.txt | 8 | 4 | 3 | 1 | 1 | 1 | 1 | 0 | 1 | 3 | 3 | 5 | 0 | 412 |
| umowa-04.txt | 9 | 2 | 3 | 1 | 1 | 0 | 1 | 0 | 1 | 2 | 2 | 4 | 0 | 430 |
| umowa-05.txt | 10 | 2 | 2 | 2 | 0 | 0 | 0 | 3 | 1 | 1 | 2 | 5 | 1 | 427 |
| umowa-06.txt | 10 | 4 | 2 | 0 | 2 | 2 | 1 | 0 | 1 | 5 | 4 | 4 | 0 | 422 |
| umowa-07.txt | 10 | 3 | 3 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 3 | 5 | 0 | 452 |
| umowa-08.txt | 11 | 5 | 2 | 0 | 1 | 2 | 2 | 0 | 0 | 3 | 2 | 6 | 1 | 449 |
| umowa-09.txt | 12 | 5 | 2 | 0 | 2 | 1 | 0 | 0 | 1 | 2 | 2 | 6 | 0 | 445 |
| umowa-10.txt | 14 | 6 | 3 | 0 | 3 | 3 | 1 | 0 | 1 | 2 | 3 | 5 | 0 | 449 |
| umowa-11.txt | 11 | 5 | 3 | 0 | 2 | 1 | 0 | 0 | 1 | 2 | 3 | 6 | 0 | 456 |
| umowa-12.txt | 12 | 3 | 2 | 1 | 2 | 1 | 1 | 0 | 1 | 2 | 2 | 4 | 0 | 438 |
| umowa-13.txt | 10 | 1 | 2 | 3 | 0 | 0 | 0 | 2 | 1 | 1 | 3 | 6 | 1 | 436 |
| umowa-14.txt | 10 | 4 | 3 | 0 | 2 | 2 | 1 | 0 | 1 | 2 | 2 | 5 | 0 | 477 |
| umowa-15.txt | 13 | 3 | 3 | 1 | 2 | 1 | 1 | 0 | 1 | 3 | 3 | 5 | 0 | 410 |
| umowa-16.txt | 9 | 5 | 3 | 1 | 2 | 1 | 0 | 0 | 1 | 3 | 3 | 5 | 0 | 445 |
| umowa-17.txt | 12 | 4 | 2 | 0 | 2 | 2 | 1 | 0 | 1 | 3 | 3 | 5 | 0 | 440 |
| umowa-18.txt | 9 | 5 | 2 | 0 | 2 | 2 | 1 | 0 | 1 | 3 | 3 | 5 | 0 | 454 |
| umowa-19.txt | 11 | 4 | 3 | 1 | 1 | 1 | 0 | 1 | 1 | 2 | 3 | 5 | 0 | 481 |
| umowa-20.txt | 15 | 2 | 3 | 3 | 0 | 0 | 0 | 2 | 1 | 3 | 4 | 5 | 1 | 447 |
| umowa-21.txt | 13 | 4 | 2 | 0 | 2 | 2 | 0 | 0 | 0 | 2 | 3 | 6 | 0 | 425 |
| umowa-22.txt | 15 | 3 | 4 | 3 | 3 | 0 | 0 | 0 | 1 | 3 | 3 | 5 | 0 | 476 |
| umowa-23.txt | 12 | 7 | 2 | 0 | 2 | 2 | 0 | 0 | 1 | 2 | 3 | 6 | 0 | 475 |
| umowa-24.txt | 17 | 4 | 2 | 3 | 1 | 1 | 1 | 4 | 1 | 3 | 5 | 5 | 0 | 454 |
| **Razem** | 276 | 90 | 63 | 24 | 36 | 28 | 14 | 14 | 21 | 57 | 69 | 125 | 4 | 10695 |

## Narzędzia

`python3 narzedzia/sprawdz.py` sprawdza liczbę plików, znaczniki, sumy, długość i nieoznaczone powtórzenia (`--tematy` wypisuje słowa do ręcznego przeglądu odmian). `narzedzia/generuj.py` wstawił numery w miejsca `@klucz`; na gotowych plikach nic nie zmienia.
