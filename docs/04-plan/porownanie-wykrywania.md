# Porównanie wykrywania danych: reguły, model, oba razem

Pomiar z 2026-12-31 do karty W-09 (Z4, Z5, Z8; K8 i K13). Zadanie #115.

## Dla właściciela

Sprawdziliśmy, ile danych zostaje w umowie po ukryciu trzema sposobami. Użyliśmy 24 zmyślonych umów, których nikt wcześniej nie
użył do poprawiania narzędzi. Są w nich 124 osoby.

| Zostało w umowach | Same reguły | Sam model | Reguły i model razem |
|---|---|---|---|
| Osoby (próg: najwyżej 10%) | **44%** (54 ze 124) | **1,6%** (2 ze 124) | **0%** (0 ze 124) |
| Firmy, gminy, szkoły | 67% (60 z 90) | 26% (23 z 90) | 18% (16 z 90) |
| Adresy, z których widać więcej niż miejscowość | 29% (18 z 63) | 10% (6 z 63) | 2% (1 z 63) |
| Numery, e-maile, telefony | 11% (30 z 267) | 2% (5 z 267) | 1% (2 z 267) |
| Ukryto niepotrzebnie | 0 miejsc | 63 miejsca | 49 miejsc |
| Mieści się w progu 10% osób | **nie** | **tak** | **tak** |

**Co zostaje w tekście (dane zmyślone):**

- **Same reguły:** całe „Szewczyk Damian”, „Lena van der Berg” i „Zygfryd Zając”; samo imię lub inicjał, na przykład „Alina █████”;
  telefony stacjonarne, na przykład „41 555 01 20”; „Gmina Lipnica Śląska”. Osoba została w 23 z 24 umów.
- **Razem:** żadna osoba. Zostają nazwy „VOLT” i „Hebanu”, słowa „Szkoła Podstawowa”, końcówki dwóch telefonów i nazwa miejscowości
  w 26 adresach („██████ Kielce”). Niepotrzebnie znikają najczęściej słowa „pan”, „pani” i tytuły przy nazwisku (31 z 49 miejsc), a czasem
  coś ważniejszego, na przykład „Skoda Octavia” albo „Sąd Okręgowy”. To średnio dwa miejsca na umowę.

**Ile kosztuje model:** pobranie około 144 MB, około 2 sekund na uruchomienie i około 650–710 MB pamięci. Umowa 60-stronicowa zajęła
ponad 2,5 minuty na iMacu z procesorem z 2012 roku. Same reguły potrzebują na nią ułamka sekundy.

**Rekomendacja: reguły i model razem.** Same reguły zostawiają ponad cztery razy więcej osób, niż dopuszcza próg. Model to
zmienia. Ceną są niepotrzebnie ukryte słowa, których same reguły nie ukrywają. Osobną pozycję, na przykład „Skoda Octavia”, użytkownik
odznaczy na liście, ale „pani” ukrytego razem z nazwiskiem już nie. Reguły warto zachować przy modelu: nic nie kosztują, znajdują dane, które model pomija, i działają, gdy model się nie załaduje.
Rekomendacja wynika z umów, nie z zestawów, na których dobieraliśmy ustawienia.

**Czego ten wynik nie obiecuje:** zero pominiętych osób w 24 umowach nie znaczy, że Redacta nigdy nikogo nie pominie; przy takiej
próbie prawdziwy odsetek może sięgać około 3%. Umowy napisał model językowy, więc prawdziwe dokumenty mogą być trudniejsze.
Użytkownik nadal musi przejrzeć tekst. Nie wiemy też jeszcze, jak model działa w prawdziwym Wordzie.

**Pytanie do decyzji:** czy przygotowujemy pierwszą wersję z regułami i modelem razem, pod warunkiem udanej próby w prawdziwym Wordzie?

- **Tak (rekomendowane):** przed włączeniem modelu sprawdzamy w Wordzie czas, pamięć i to, czy panel odpowiada.
- **Nie, same reguły:** bez pobierania i czekania, ale trzeba podnieść próg 10% albo znacznie poprawić reguły i zmierzyć je na nowych umowach.

## Wyniki na umowach

W nawiasie: 95-procentowy przedział ufności (Wilson). „Zostało” oznacza, że zostało całe miejsce albo jego istotna część.

| Zostało w tekście | A: reguły | B: model | C: razem |
|---|---|---|---|
| **Osoby w dokumencie** | 54 z 124: 43,5% (35,1–52,3%) | 2 z 124: 1,6% (0,4–5,7%) | 0 z 124: 0,0% (0,0–3,0%) |
| Osoby, wystąpienia | 79 z 276: 28,6% (23,6–34,2%) | 2 z 276: 0,7% (0,2–2,6%) | 0 z 276: 0,0% (0,0–1,4%) |
| – w tym ukryte tylko częściowo | 44 | 0 | 0 |
| Firmy | 60 z 90: 66,7% (56,4–75,5%) | 23 z 90: 25,6% (17,7–35,4%) | 16 z 90: 17,8% (11,2–26,9%) |
| – w tym ukryte tylko częściowo | 14 | 13 | 13 |
| Adresy | 62 z 63: 98,4% (91,5–99,7%) | 31 z 63: 49,2% (37,3–61,2%) | 27 z 63: 42,9% (31,4–55,1%) |
| – z tego została tylko nazwa miejscowości | 44 | 25 | 26 |
| Adresy bez tych z samą miejscowością | 18 z 63: 28,6% (18,9–40,7%) | 6 z 63: 9,5% (4,4–19,3%) | 1 z 63: 1,6% (0,3–8,5%) |
| Numery, e-maile, telefony | 30 z 267: 11,2% (8,0–15,6%) | 5 z 267: 1,9% (0,8–4,3%) | 2 z 267: 0,7% (0,2–2,7%) |
| – w tym numery z błędną sumą kontrolną | 1 z 4 | 0 z 4 | 0 z 4 |
| Fałszywe alarmy | 0 | 55 | 43 |
| Zjedzone miejsca NIE | 0 z 125: 0,0% (0,0–3,0%) | 8 z 125: 6,4% (3,3–12,1%) | 6 z 125: 4,8% (2,2–10,1%) |
| Ukryta sama miejscowość (poza alarmami) | 0 | 3 | 6 |
| Ukryta data urodzenia albo działka (poza alarmami) | 0 | 1 | 0 |

„Ukryto niepotrzebnie” w części dla właściciela to fałszywe alarmy i zjedzone NIE razem (B: 55 + 8, C: 43 + 6).
Alarm to każdy ciągły fragment ukryty poza oznaczeniami, także „pani” w ukrytym „pani Nowak”. W C takich zwrotów i tytułów jest 31 z 43.

**Próg Z5 (najwyżej 10% osób):** B i C mieszczą się w nim razem z górną granicą przedziału. A się nie mieści, nawet z dolną granicą.

**Czy A przegrywa przez surowe liczenie?** Nie. W 43 z 44 częściowych trafień reguły ukryły nazwisko, a zostało imię albo inicjał
(w jednym został człon nazwiska). Gdyby samo imię lub inicjał uznać za wystarczające ukrycie, A zostawiałoby 23 ze 124 osób, czyli
18,5% (12,7–26,3%), nadal powyżej progu. B i C się nie zmieniają. To obliczenie dodane po pomiarze
(`scripts/porownanie-wykrywania/lagodnie.ts`); wynikiem jest tabela wyżej.

**B czy C?** Różnica w osobach (2 i 0) jest za mała, żeby coś z niej wnioskować. Za C przemawia mniej pominięć w firmach
(16 zamiast 23), adresach i numerach oraz trochę mniej fałszywych alarmów (43 zamiast 55), choć pojedyncze różnice mogą być przypadkowe.
Reguły są też potrzebne przy awarii modelu (karta, Z6).

### Co pomija wariant C

- **Firmy (16):** 13 częściowo, głównie jednostki publiczne: „Gmina ██████”, „Szkoła Podstawowa”, w kilku miejscach z nazwą
  miejscowości („Sośnica ██████”). W całości zostały trzy: „VOLT”, „Hebanu” i „„Kropelka””.
- **Adresy:** 26 razy sama miejscowość oraz „skr. poczt. ███, ██████ Kraków 1”.
- **Numery:** dwa telefony stacjonarne zapisane obok siebie, zostały ich ostatnie cyfry.
- **Ukryte bez potrzeby:** zwroty i tytuły przy nazwisku („pani”, „dr”, „inż.”), nazwy sądów i urzędów, ZUS, „Skoda Octavia”, „Wójta”, „analityczka”, „sektory 4–6”.

W 10 z 24 umów po wariancie C zostało coś więcej niż nazwa miejscowości (A: 24, B: 18). Ręczne dodawanie danych w panelu jest więc
potrzebne także z modelem.

### Wynik pierwszy i poprawki liczenia

Pierwszy pomiar wykonał kod z commita `3d612bf`, bez zmian. Potem poprawiliśmy pięć błędów w samym liczeniu: dwa znalezione przy
przeglądzie wyników i trzy wskazane w review. Każda poprawka działa tak samo dla A, B i C. Wykrywania, progu, łączenia ani oznaczeń umów nie
zmienialiśmy.

1. **Odmiana „-ia”.** „Adam Gwóźdź” i „Adama Gwoździa” (umowa 14) były liczone jako dwie osoby.
2. **Człon miejscowości jako alarm.** „Zawarta w Olszance [Dolnej]” to ukryta sama miejscowość (zasada 2 niżej), a nie fałszywy alarm.
3. **Osoby sprawdzone ręcznie** (review). „Eleonora Szymańska z domu Kopeć” (umowa 20) była liczona jako dwie osoby. Przypisanie wszystkich
   276 wystąpień w 24 umowach sprawdziliśmy ręcznie i zapisaliśmy w `osoby-w-umowach.json`. Oprócz „Kopeć” poprawiliśmy cztery nazwiska
   przypisane nie tej osobie albo tylko jednej z dwóch (umowy 5, 14 i 24); nie zmieniło to liczby osób.
4. **Ukryty tekst obok danych** (review). Gdy pozycja obejmowała dane i słowa obok, na przykład „pani Nowak”, nadmiar nie był liczony. Teraz
   każdy ciągły fragment poza oznaczeniami to alarm, z wyjątkiem samej miejscowości, daty urodzenia i numeru działki.
5. **Wielowyrazowe ulice** (review). Pozostawione „Krzyży” z „pl. Trzech Krzyży” byłoby uznane za miejscowość. W danych taki przypadek nie
   wystąpił, więc liczby się nie zmieniły.

Umowy (A / B / C):

| Po poprawce | Osoby pominięte | Fałszywe alarmy | Ukryta sama miejscowość | Skrót wyniku |
|---|---|---|---|---|
| Pierwszy wynik | 55 / 2 / 0 ze 126 (43,7% / 1,6% / 0%) | 0 / 23 / 14 | 0 / 0 / 0 | `7b8ab687a0229d3f` |
| 1 i 2 | 55 / 2 / 0 ze 125 (44,0% / 1,6% / 0%) | 0 / 20 / 8 | 0 / 3 / 6 | `518c57aa40428a57` |
| 3 | 54 / 2 / 0 ze 124 (43,5% / 1,6% / 0%) | 0 / 20 / 8 | 0 / 3 / 6 | `11b631cafb74f231` |
| 4 | bez zmian | 0 / **55** / **43** | 0 / 3 / 6 | `19edb890c53fe6c9` |
| 5 | bez zmian | bez zmian | bez zmian | `19edb890c53fe6c9` |

Zestawy 1–5 zmieniła tylko poprawka 4: fałszywe alarmy z 1 / 31 / 6 na 14 / 55 / 45, a ukryta sama miejscowość z 0 / 0 / 0 na 0 / 1 / 1.
Pozostałe wiersze umów i zestawów są takie same przed poprawkami i po nich.

Poprawka 2 działa na korzyść B i C, a poprawka 4 wyraźnie na ich niekorzyść. Rekomendacja się nie zmienia, bo opiera się na pominiętych
osobach: A nadal jest daleko poza progiem 10%, a B i C się w nim mieszczą.

## Wyniki na zestawach 1–5

390 fragmentów Let It Be. Te wyniki nie są podstawą rekomendacji: autorzy reguł używali zestawów do ich poprawiania, a my wybraliśmy na
nich próg i łączenie. Dokumentem jest tu jeden fragment. Wyniki każdego zestawu osobno wypisuje `pnpm porownanie`.

| Zostało w tekście | A: reguły | B: model | C: razem |
|---|---|---|---|
| **Osoby w dokumencie** | 122 z 492: 24,8% (21,2–28,8%) | 24 z 492: 4,9% (3,3–7,2%) | 10 z 492: 2,0% (1,1–3,7%) |
| Osoby, wystąpienia | 133 z 561: 23,7% (20,4–27,4%) | 24 z 561: 4,3% (2,9–6,3%) | 10 z 561: 1,8% (1,0–3,2%) |
| Firmy | 121 z 338: 35,8% (30,9–41,0%) | 33 z 338: 9,8% (7,0–13,4%) | 20 z 338: 5,9% (3,9–9,0%) |
| Adresy | 103 z 103: 100,0% (96,4–100,0%) | 93 z 103: 90,3% (83,0–94,6%) | 93 z 103: 90,3% (83,0–94,6%) |
| Adresy bez tych z samą miejscowością | 26 z 103: 25,2% (17,8–34,4%) | 2 z 103: 1,9% (0,5–6,8%) | 1 z 103: 1,0% (0,2–5,3%) |
| Numery, e-maile, telefony | 20 z 318: 6,3% (4,1–9,5%) | 0 z 318: 0,0% (0,0–1,2%) | 0 z 318: 0,0% (0,0–1,2%) |
| Fałszywe alarmy | 14 | 55 | 45 |
| Zjedzone miejsca NIE | 0 z 116: 0,0% (0,0–3,2%) | 16 z 116: 13,8% (8,7–21,2%) | 7 z 116: 6,0% (3,0–11,9%) |
| Ukryta sama miejscowość (poza alarmami) | 0 | 1 | 1 |

## Koszt modelu

Zmierzone przez `pnpm porownanie:koszt` na iMacu: Intel Core i5-3470S 2,9 GHz, 24 GB pamięci, Node 26.15.1, jeden wątek WASM.

| Co | Wynik |
|---|---|
| Pobranie: model | 125,1 MB (104,9 MB po kompresji gzip) |
| Pobranie: tokenizer | 3,7 MB (0,7 MB) |
| Pobranie: silnik WASM i biblioteki | 15,0 MB (3,9 MB) |
| **Pobranie razem** | **143,8 MB (109,5 MB)** |
| Uruchomienie modelu z dysku, 6 pomiarów w nowych procesach | 1,4–2,4 s, pierwsze zdanie dodatkowo 0,2–0,3 s |
| **Umowa 60-stronicowa** (95 tys. znaków, 17 tys. tokenów), 2 pomiary | **157 i 160 s**, w tym 138 s czasu procesora |
| Ta sama umowa, same reguły | poniżej 0,1 s |
| Pamięć procesu: przed modelem, po starcie, szczyt przy umowie | ok. 74, 650 i 710 MB |

Na komputerze działały w tym czasie inne programy (średnie obciążenie około 7 przy 4 rdzeniach), więc na wolnym komputerze umowa
trwałaby bliżej 138 s.

**Czego pomiar w Node nie mówi o prawdziwym Wordzie:**

- ile trwa pobranie i czy Word zachowa pliki w pamięci podręcznej do następnego otwarcia panelu;
- ile pamięci dostanie panel i czy Word go nie zamknie, zwłaszcza na Macu (Safari/WebKit) i w Wordzie w przeglądarce;
- jak szybko działa WASM w silniku przeglądarki zamiast w Node;
- czy panel odpowiada podczas liczenia (karta wymaga pracy poza głównym wątkiem);
- jak wypadnie to na innych komputerach: nowszy powinien być szybszy, ale tego nie zmierzyliśmy.

Te punkty sprawdza próba w Wordzie (K12).

## Jak mierzyliśmy

- **A:** reguły Let It Be 0.8.0 (MateMatic Solutions, Apache 2.0, commit `e52a368`) z propagacją nazwisk.
- **B:** model `lexedit/herbert-polish-legal-ner` (CC BY 4.0, rewizja `3b0f37e527cd65f863dde911ab908da6b3b2534a`), próg osoby 0,05.
- **C:** suma A i B, jedna pozycja na miejsce. Odpadają oczywiste pomyłki modelu, a nazwiska z modelu są szukane w dalszych miejscach.

Próg i łączenie wybraliśmy na zestawach 1–5 i zapisaliśmy w commicie `3d612bf` przed otrzymaniem umów. Po pomiarze nic nie stroiliśmy.
Próg 0,05 wybraliśmy, gdy liczenie pokazywało na zestawach 6 alarmów przy progu 0,05 i 0,1. Po poprawce 4 jest ich 45 i 41, przy 10 i 13
pominiętych osobach. Progu nie zmieniamy, bo umowy są już zmierzone.
Wszystko działało lokalnie. Uruchomienie: `scripts/porownanie-wykrywania/README.md`.

Zasady liczenia ustalone z orkiestratorem przed pomiarem na umowach:

1. Pominięty numer z błędną sumą kontrolną to błąd narzędzia (W-09, R10). Ma osobny wiersz i wlicza się do numerów.
2. Ukrycie samej miejscowości poza adresem ma osobny wiersz i nie jest fałszywym alarmem.
3. Ukrycie nieoznaczonej daty urodzenia albo numeru działki także ma osobny wiersz.
4. Nazwisko przedsiębiorcy użyte samo to OSOBA, a w nazwie działalności jest częścią FIRMY.
5. NIE to próbka. Zjedzone NIE podajemy osobno, a inne ukryte miejsca bez oznaczenia to fałszywe alarmy, z wyjątkiem punktów 2 i 3.

Osoba w dokumencie jest pominięta, gdy zostało choć jedno jej wystąpienie, także samo imię albo inicjał.
W umowach wystąpienia przypisano do osób ręcznie, w zestawach robi to `osoby.ts`.

## Ograniczenia

- **Umowy napisał model językowy.** Mają około 450 słów i są poprawnie sformatowane. Prawdziwe umowy są dłuższe, mają tabele, literówki i skany.
- **Próba jest mała:** 24 umowy i 124 osoby. Osoby z jednej umowy mają podobny zapis, więc prawdziwa niepewność jest większa niż w przedziałach.
- **Nie wiemy, na czym uczono modelu.** Jego teksty mogły być podobne do naszych.
- **Zestawy 1–5** służyły autorom do poprawiania reguł, a nam do wyboru progu.
- **Umów nie wolno już użyć jako niezależnego sprawdzianu** reguł poprawionych na podstawie tego raportu. Do tego potrzebne są nowe.
