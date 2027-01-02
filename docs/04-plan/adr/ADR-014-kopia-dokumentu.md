# ADR-014: Kopia dokumentu bez danych

Status: proponowana
Data: 2027-01-02

## Kontekst

Kopia ma nie zawierać ukrytych danych w żadnej części pliku, a oryginał ma się nie zmienić (W-26 R1, R2, R6). Plik .docx trzyma tekst w wielu miejscach: w treści, nagłówkach, przypisach, polach tekstowych, komentarzach, linkach, kodach pól, opisach obrazów i właściwościach. Obecna funkcja `zamienWPakiecie` powstała do próby w Wordzie i obsługuje tylko część z nich.

## Decyzja

- Kopia powstaje z pakietu .docx pobranego przez Office.js, w pamięci panelu, z limitami z ADR-005. Otwartego dokumentu nie zmieniamy.
- XML czyta i zapisuje parser, a nie wyrażenia regularne. Tekst akapitu składamy ze wszystkich fragmentów formatowania, zamieniamy i zapisujemy tak, żeby układ akapitu został.
- Wykrywanie i zamiana widzą ten sam tekst: po przyjęciu wstawień i bez tekstu usuniętego w śledzonych zmianach. Obejmuje on treść, tabele, nagłówki, stopki, przypisy, pola tekstowe z zapasową kopią i tekst ukryty.

| Część pliku | Co robimy |
|---|---|
| Tekst wymieniony wyżej | Zamiana na etykietę albo „[…]” |
| Śledzone zmiany | Wstawienia zostają zwykłym tekstem, usunięcia znikają |
| Komentarze, osoby, historia, identyfikatory edycji | Usuwamy |
| Właściwości podstawowe, rozszerzone i własne, miniatura strony, ścieżka szablonu, zmienne dokumentu, dane korespondencji seryjnej | Usuwamy albo czyścimy |
| Dane dodatkowe XML i ich powiązania z polami formularza | Usuwamy; w polu zostaje zamieniony tekst |
| Link, którego adres zawiera ukrytą wartość | Usuwamy link, zostaje zamieniony tekst |
| Kod pola, nazwa zakładki, opis i nazwa obrazu z ukrytą wartością | Zamieniamy albo usuwamy z poprawieniem odwołań |
| Obrazy i osadzone pliki | Zostają bez sprawdzenia, użytkownik widzi ostrzeżenie z karty |
| Część nieznanego rodzaju | Nie przechodzi do kopii; gdy bez niej plik byłby uszkodzony, kopia nie powstaje |

- **Kontrola:** panel otwiera gotowy plik od nowa i szuka każdej ukrytej wartości i jej znalezionych form w każdej części: w tekście złożonym z fragmentów, w atrybutach i w adresach linków. Porównanie pomija wielkość liter, rodzaj odstępów oraz myślniki i spacje w numerach. Trafienie oznacza brak kopii.
- Kontrola używa własnego odczytu, a nie funkcji, która robiła zamianę. Inaczej ten sam błąd ukryłby się w obu.
- Kopia do publikacji ma „[…]”, bez znacznika, numerów i klucza. Kopia do pracy z AI ma etykiety i losowy znacznik z ADR-015.
- **Oddanie pliku:** kopia do pracy z AI otwiera się jako nowy dokument, a w Wordzie w przeglądarce jest pobierana jako plik. Kopia do publikacji zawsze jest pobierana. Po każdej próbie jest druga droga, tak jak w raporcie. Nazwa pliku jest stała („kopia-do-ai.docx”, „kopia-do-publikacji.docx”), bo nazwa oryginału może zawierać dane.

## Rozważane opcje

1. Pakiet .docx w panelu (wybrana): sięga do wszystkich części i nie rusza oryginału.
2. Zamiana w otwartym dokumencie przez Office.js i zapis jako: nie widzi właściwości ani kodów pól, a błąd zmienia oryginał.
3. Nowy dokument z samego tekstu: pewne usunięcie danych, ale traci układ, którego wymaga W-26/K10.

## Konsekwencje

- Kontrola nie znajdzie danych, których nie było na liście, ani tekstu na obrazach. Ekran mówi o tym wprost.
- Otwieranie i układ kopii w prawdziwym Wordzie sprawdza człowiek.
- Ekran próby dalej używa swojej funkcji, a aplikacja nowej.

Minimalne dowody: testy na pliku z daną w każdym wierszu tabeli i przeszukanie rozpakowanej kopii (W-26/K1), nazwisko w trzech fragmentach (K2), podstawiony błąd zamiany (K5), porównanie oryginału przed i po (K9), pakiet uszkodzony i za duży.
