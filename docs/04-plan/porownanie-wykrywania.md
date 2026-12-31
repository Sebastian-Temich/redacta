# Porównanie wykrywania danych: reguły, model, oba razem

Pomiar z 2026-12-31 do karty W-09 (Z4, Z5, Z8; K8 i K13). Zadanie #115.

## Dla właściciela

Sprawdziliśmy, ile danych zostaje w umowie po ukryciu trzema sposobami. Użyliśmy 24 zmyślonych umów, których nikt wcześniej nie
użył do poprawiania narzędzi. Jest w nich 125 osób.

| Zostało w umowach | Same reguły | Sam model | Reguły i model razem |
|---|---|---|---|
| Osoby (próg: najwyżej 10%) | **44%** (55 ze 125) | **1,6%** (2 ze 125) | **0%** (0 ze 125) |
| Firmy, gminy, szkoły | 67% (60 z 90) | 26% (23 z 90) | 18% (16 z 90) |
| Adresy, z których widać więcej niż miejscowość | 29% (18 z 63) | 10% (6 z 63) | 2% (1 z 63) |
| Numery, e-maile, telefony | 11% (30 z 267) | 2% (5 z 267) | 1% (2 z 267) |
| Ukryto niepotrzebnie | 0 miejsc | 28 miejsc | 14 miejsc |
| Mieści się w progu 10% osób | **nie** | **tak** | **tak** |

**Co zostaje w tekście (dane zmyślone):**

- **Same reguły:** całe „Szewczyk Damian”, „Lena van der Berg” i „Zygfryd Zając”; samo imię lub inicjał, na przykład „Alina █████”;
  telefony stacjonarne, na przykład „41 555 01 20”; „Gmina Lipnica Śląska”. Osoba została w 23 z 24 umów.
- **Razem:** żadna osoba. Zostają nazwy „VOLT” i „Hebanu”, słowa „Szkoła Podstawowa”, końcówki dwóch telefonów i nazwa miejscowości
  w 26 adresach („██████ Kielce”). Niepotrzebnie znika na przykład „Skoda Octavia” albo „Sąd Okręgowy”.

**Ile kosztuje model:** pobranie około 144 MB, około 2 sekund na uruchomienie i około 650–710 MB pamięci. Umowa 60-stronicowa zajęła
ponad 2,5 minuty na iMacu z procesorem z 2012 roku. Same reguły potrzebują na nią ułamka sekundy.

**Rekomendacja: reguły i model razem.** Same reguły zostawiają ponad cztery razy więcej osób, niż dopuszcza próg. Model to
zmienia. Reguły warto przy nim zachować: nic nie kosztują, zmniejszają liczbę pomyłek modelu i działają, gdy model się nie załaduje.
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
| **Osoby w dokumencie** | 55 z 125: 44,0% (35,6–52,8%) | 2 z 125: 1,6% (0,4–5,6%) | 0 z 125: 0,0% (0,0–3,0%) |
| Osoby, wystąpienia | 79 z 276: 28,6% (23,6–34,2%) | 2 z 276: 0,7% (0,2–2,6%) | 0 z 276: 0,0% (0,0–1,4%) |
| – w tym ukryte tylko częściowo | 44 | 0 | 0 |
| Firmy | 60 z 90: 66,7% (56,4–75,5%) | 23 z 90: 25,6% (17,7–35,4%) | 16 z 90: 17,8% (11,2–26,9%) |
| – w tym ukryte tylko częściowo | 14 | 13 | 13 |
| Adresy | 62 z 63: 98,4% (91,5–99,7%) | 31 z 63: 49,2% (37,3–61,2%) | 27 z 63: 42,9% (31,4–55,1%) |
| – z tego została tylko nazwa miejscowości | 44 | 25 | 26 |
| Adresy bez tych z samą miejscowością | 18 z 63: 28,6% (18,9–40,7%) | 6 z 63: 9,5% (4,4–19,3%) | 1 z 63: 1,6% (0,3–8,5%) |
| Numery, e-maile, telefony | 30 z 267: 11,2% (8,0–15,6%) | 5 z 267: 1,9% (0,8–4,3%) | 2 z 267: 0,7% (0,2–2,7%) |
| – w tym numery z błędną sumą kontrolną | 1 z 4 | 0 z 4 | 0 z 4 |
| Fałszywe alarmy | 0 | 20 | 8 |
| Zjedzone miejsca NIE | 0 z 125: 0,0% (0,0–3,0%) | 8 z 125: 6,4% (3,3–12,1%) | 6 z 125: 4,8% (2,2–10,1%) |
| Ukryta sama miejscowość (poza alarmami) | 0 | 3 | 6 |
| Ukryta data urodzenia albo działka (poza alarmami) | 0 | 1 | 0 |

„Ukryto niepotrzebnie” w części dla właściciela to fałszywe alarmy i zjedzone NIE razem (B: 20 + 8, C: 8 + 6).

**Próg Z5 (najwyżej 10% osób):** B i C mieszczą się w nim razem z górną granicą przedziału. A się nie mieści, nawet z dolną granicą.

**Czy A przegrywa przez surowe liczenie?** Nie. W 43 z 44 częściowych trafień reguły ukryły nazwisko, a zostało imię albo inicjał
(w jednym został człon nazwiska). Gdyby samo imię lub inicjał uznać za wystarczające ukrycie, A zostawiałoby 23 ze 125 osób, czyli
18,4% (12,6–26,1%), nadal powyżej progu. B i C się nie zmieniają. To obliczenie dodane po pomiarze
(`scripts/porownanie-wykrywania/lagodnie.ts`); wynikiem jest tabela wyżej.

**B czy C?** Różnica w osobach (2 i 0) jest za mała, żeby coś z niej wnioskować. Za C przemawia mniej fałszywych alarmów (8 zamiast
20) i mniej pominięć w firmach, adresach i numerach, choć pojedyncze różnice mogą być przypadkowe. Reguły są też potrzebne przy
awarii modelu (karta, Z6).

### Co pomija wariant C

- **Firmy (16):** 13 częściowo, głównie jednostki publiczne: „Gmina ██████”, „Szkoła Podstawowa”, w kilku miejscach z nazwą
  miejscowości („Sośnica ██████”). W całości zostały trzy: „VOLT”, „Hebanu” i „„Kropelka””.
- **Adresy:** 26 razy sama miejscowość oraz „skr. poczt. ███, ██████ Kraków 1”.
- **Numery:** dwa telefony stacjonarne zapisane obok siebie, zostały ich ostatnie cyfry.
- **Ukryte bez potrzeby:** nazwy sądów i urzędów, ZUS, „Skoda Octavia”, „Wójta”, „Mecenas”, „Pan”, „sektory 4–6”.

W 10 z 24 umów po wariancie C zostało coś więcej niż nazwa miejscowości (A: 24, B: 18). Ręczne dodawanie danych w panelu jest więc
potrzebne także z modelem.

### Wynik pierwszy i poprawki liczenia

Pierwszy pomiar wykonał kod z commita `3d612bf`, bez zmian. Przegląd wyników pokazał dwa błędy w samym liczeniu. Wykrywania, progu,
łączenia ani oznaczeń umów nie zmienialiśmy.

1. **Jedna osoba liczona jako dwie.** „Adam Gwóźdź” i „Adama Gwoździa” (umowa-14) nie łączyły się, bo brakowało końcówki „-ia”.
2. **Człon miejscowości jako fałszywy alarm.** „Zawarta w Olszance [Dolnej]” to ukryta sama miejscowość (zasada 2 niżej), ale kod
   rozpoznawał ją tylko przy typie ADRES, a model oznacza taki człon jako osobę.

| Umowy | A przed → po | B przed → po | C przed → po |
|---|---|---|---|
| Osoby w dokumencie | 55 z 126 (43,7%) → 55 z 125 (44,0%) | 2 z 126 (1,6%) → 2 z 125 (1,6%) | 0 z 126 → 0 z 125 |
| Fałszywe alarmy | 0 → 0 | 23 → 20 | 14 → 8 |
| Ukryta sama miejscowość | 0 → 0 | 0 → 3 | 0 → 6 |

Druga poprawka działa na korzyść B i C, dlatego podajemy obie wersje. Pozostałe wiersze umów i wszystkie wyniki zestawów są takie same.
Skrót wyniku: `7b8ab687a0229d3f` przed, `518c57aa40428a57` po.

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
| Fałszywe alarmy | 1 | 31 | 6 |
| Zjedzone miejsca NIE | 0 z 116: 0,0% (0,0–3,2%) | 16 z 116: 13,8% (8,7–21,2%) | 7 z 116: 6,0% (3,0–11,9%) |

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
Wszystko działało lokalnie. Uruchomienie: `scripts/porownanie-wykrywania/README.md`.

Zasady liczenia ustalone z orkiestratorem przed pomiarem na umowach:

1. Pominięty numer z błędną sumą kontrolną to błąd narzędzia (W-09, R10). Ma osobny wiersz i wlicza się do numerów.
2. Ukrycie samej miejscowości poza adresem ma osobny wiersz i nie jest fałszywym alarmem.
3. Ukrycie nieoznaczonej daty urodzenia albo numeru działki także ma osobny wiersz.
4. Nazwisko przedsiębiorcy użyte samo to OSOBA, a w nazwie działalności jest częścią FIRMY.
5. NIE to próbka. Zjedzone NIE podajemy osobno, a inne ukryte miejsca bez oznaczenia to fałszywe alarmy, z wyjątkiem punktów 2 i 3.

Osoba w dokumencie jest pominięta, gdy zostało choć jedno jej wystąpienie, także samo imię albo inicjał.

## Ograniczenia

- **Umowy napisał model językowy.** Mają około 450 słów i są poprawnie sformatowane. Prawdziwe umowy są dłuższe, mają tabele, literówki i skany.
- **Próba jest mała:** 24 umowy i 125 osób. Osoby z jednej umowy mają podobny zapis, więc prawdziwa niepewność jest większa niż w przedziałach.
- **Nie wiemy, na czym uczono modelu.** Jego teksty mogły być podobne do naszych.
- **Zestawy 1–5** służyły autorom do poprawiania reguł, a nam do wyboru progu.
- **Umów nie wolno już użyć jako niezależnego sprawdzianu** reguł poprawionych na podstawie tego raportu. Do tego potrzebne są nowe.
