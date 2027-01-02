# ADR-015: Klucz do kopii i przywracanie danych

Status: proponowana
Data: 2027-01-02

## Kontekst

Klucz łączy etykiety z prawdziwymi danymi, więc sam jest daną osobową. Ma zostać na komputerze najwyżej 30 dni i dać się usunąć (W-26 R5). Trzy wymagania trzeba pogodzić:

- różne formy jednej osoby mają jedną etykietę (W-09/K11), a przywrócony tekst ma być identyczny z oryginałem (W-26/K3);
- etykiety różnych kopii są takie same, na przykład OSOBA_1, a po usunięciu klucza jednej kopii Redacta ma powiedzieć, że go nie ma (W-26/K11), zamiast wstawić dane z innej;
- w próbie w Wordzie w przeglądarce jedna etykieta z adresem e-mail nie dała się zamienić. Przyczyny nie ustalono.

## Decyzja

**Klucz**

- Zapis jest w magazynie przeglądarki panelu, z przedrostkiem z Office i osobnym kluczem dla każdej kopii. Nie trafia na serwer, do logów ani do pliku kopii.
- Zawiera: losowy identyfikator kopii, czas utworzenia, konto, nazwę oryginału do wyboru z listy, etykiety z formą podstawową oraz formy użyte w kolejnych miejscach każdego akapitu. Akapit kopii rozpoznaje skrót jego tekstu i numer kolejnego wystąpienia takiego samego tekstu w tej samej części dokumentu.
- Klucz widzi tylko konto, które utworzyło kopię. Wylogowanie go nie usuwa. „Usuń wszystkie klucze” usuwa klucze wszystkich kont na tym komputerze.
- Klucze starsze niż 30 dni panel usuwa przy każdym otwarciu, przed logowaniem. Zegar cofnięty przez użytkownika nie przedłuża ważności.
- Kolejność: kontrola kopii, zapis klucza i dopiero oddanie pliku. Gdy klucza nie da się zapisać, kopia do pracy z AI nie powstaje. Kopia do publikacji nie zapisuje niczego.
- Do utworzenia kopii lista danych jest tylko w pamięci panelu (W-09 R6).

**Właściwa kopia**

- Kopia do pracy z AI ma ukrytą zakładkę Worda z losowym identyfikatorem na początku i na końcu treści. Nie zawiera on danych i nie jest właściwością pliku.
- Jest identyfikator i klucz: używamy tego klucza. Jest identyfikator bez klucza: „Na tym komputerze nie ma klucza do tych etykiet…”, bez proponowania innych.
- Nie ma identyfikatora, bo użytkownik wkleił odpowiedź do innego dokumentu: panel pokazuje kopie z tymi etykietami, z nazwą i czasem, a użytkownik wybiera, także gdy jest jedna. Przed zamianą widzi listę etykiet i danych.

**Przywracanie**

- Zmienia otwarty dokument przez Office.js, tylko po „Przywróć dane”. Śledzenie zmian jest na ten czas wyłączone i wraca także po błędzie.
- Akapit taki sam jak w kopii dostaje dokładne formy z oryginału. W akapicie zmienionym przez AI wstawiamy formę podstawową, a ekran prosi o sprawdzenie odmiany.
- Powtórzone akapity, na przykład samo „OSOBA_1” w dwóch komórkach, dostają formy po kolei, gdy jest ich tyle samo co w kopii. Przy innej liczbie i różnych formach wstawiamy formę podstawową z tą samą prośbą.
- Zakres zamiany i to, co robimy z częścią niedostępną:

| Część dokumentu | Dostęp | Gdy go brakuje |
|---|---|---|
| Treść, tabele | WordApi 1.1 | nie dotyczy |
| Nagłówki i stopki: zwykłe, pierwszej strony i stron parzystych, w każdej sekcji | WordApi 1.1 | nie dotyczy |
| Przypisy dolne i końcowe | WordApi 1.5 | nie dotyczy, bo Redacta wymaga 1.6 |
| Pola tekstowe | WordApiDesktop 1.2, tylko Word na komputerze | etykiety zostają, panel je wymienia |
| Tekst ukryty | razem z częścią, w której leży; zachowanie Worda do sprawdzenia w próbie | etykiety zostają, panel je wymienia |

- Po zamianie panel pobiera cały plik dokumentu i szuka etykiet we wszystkich tych częściach, także w tych, których Office.js nie zamienił. Liczba w wyniku pochodzi z tego odczytu.
- Gdy znane etykiety zostały, wynik jest częściowy: „Przywróciliśmy 5 z 6 etykiet. Zostały w polach tekstowych: TELEFON_1. Zamień je ręcznie.” z danymi na liście obok. To nowy tekst, którego nie ma w karcie; właściciel potwierdza go razem z planem.
- Adresy z danymi nie są w kopii linkami (ADR-014), więc znika najbardziej prawdopodobna przyczyna nieudanej próby. Potwierdza to próba w prawdziwym Wordzie. Gdy etykiety nadal zostaną, zamiana przechodzi na pakiet .docx otwierany jako nowy dokument; to osobna decyzja, bo zmienia przebieg z karty.
- Zmienione etykiety („OSOBA 1”, „[osoba_1]”) dopasowujemy tylko wtedy, gdy wskazują jedną pozycję. OSOBA_1 nie pasuje do OSOBA_10.

## Rozważane opcje

- Osobna etykieta dla każdej formy nazwiska: proste przywracanie, ale AI widzi jedną osobę jako kilka. Karta tego zabrania.
- Dobieranie klucza po samych etykietach: po usunięciu właściwego klucza wstawiłoby dane z innej umowy.
- Szyfrowanie klucza hasłem użytkownika: lepsza ochrona na wspólnym komputerze, ale zapomniane hasło oznacza utratę danych. Karta go nie przewiduje. Szyfrowanie kluczem z tego samego magazynu nie daje realnej ochrony.

## Konsekwencje

- Kto ma dostęp do konta systemowego na komputerze, może odczytać klucz. Ekran mówi, że klucz jest na tym komputerze, i daje go usunąć.
- Wyczyszczenie danych przeglądarki albo Worda usuwa klucz. Oryginał zostaje.

Minimalne dowody: W-26/K3 na tekście z odmianą i z dwoma różnymi akapitami, które w kopii są takie same; przywrócenie w tabeli, nagłówku pierwszej strony, stopce i przypisie; etykieta w polu tekstowym bez WordApiDesktop 1.2 zgłoszona jako nieprzywrócona; K4, K7, K8, K11 i K12, zmiana konta, pełny magazyn, przywrócenie trybu śledzenia po błędzie, nagranie ruchu bez klucza i tekstu (K6).
