import type { TrescPoradnika } from './typy.ts';

export default {
  tytul: 'Anonimizacja dokumentów w BIP: co i jak ukryć',
  opis:
    'Co ukryć przed publikacją dokumentu w BIP, na jakiej podstawie i jak nie zostawić danych w pliku. Tabela, częste błędy i odpowiedzi na pytania.',
  sciezka: 'Anonimizacja dokumentów w BIP',
  naglowek: 'Jak zanonimizować dokument przed publikacją w BIP?',
  odpowiedz:
    'Usuń z kopii dokumentu dane, które naruszają prywatność osób lub tajemnicę przedsiębiorcy, a potem sprawdź, czy z reszty tekstu nie wynika, o kogo chodzi. Dane usuń z pliku na stałe, nie tylko zakryj. Zaznacz, co i na jakiej podstawie ukryto.',
  stanPrawny: 'grudzień 2026 r.',
  sekcje: [
    {
      naglowek: 'Co ukryć przed publikacją dokumentu?',
      tabela: {
        nazwa: 'Co ukryć przed publikacją',
        kolumny: ['Informacja', 'Co z nią zrobić', 'Podstawa'],
        wiersze: [
          [
            'Dane osoby prywatnej',
            'Ukryj imię, nazwisko, adres, PESEL, telefon i inne dane, które naruszają jej prywatność.',
            'art. 5 ust. 2 ustawy o dostępie do informacji publicznej',
          ],
          [
            'Dane osoby pełniącej funkcję publiczną',
            'Zostaw to, co ma związek z funkcją. Ukryj dane prywatne, na przykład adres domowy.',
            'art. 5 ust. 2 ustawy o dostępie do informacji publicznej',
          ],
          [
            'Tajemnica przedsiębiorcy',
            'Ukryj informacje, które firma skutecznie zastrzegła, na przykład rozwiązania techniczne.',
            'art. 5 ust. 2 ustawy o dostępie do informacji publicznej',
          ],
          [
            'Nazwa, NIP i REGON spółki',
            'RODO nie chroni danych osób prawnych. Sprawdź, czy jest inny powód, żeby je ukryć.',
            'motyw 14 RODO',
          ],
          [
            'Zbędne dane osobowe',
            'Nie publikuj więcej, niż wymaga cel publikacji.',
            'art. 5 ust. 1 lit. c RODO',
          ],
          [
            'Informacja o ukryciu',
            'Podaj zakres, podstawę, kto wyłączył jawność i w czyim interesie.',
            'art. 8 ust. 5 ustawy o dostępie do informacji publicznej',
          ],
        ],
      },
    },
    {
      naglowek: 'Kopia do AI a kopia do publikacji',
      tabela: {
        nazwa: 'Kopia do AI i do publikacji',
        kolumny: ['', 'Kopia do pracy z AI', 'Kopia do publikacji'],
        wiersze: [
          [
            'Co zastępuje dane',
            'Etykiety, na przykład OSOBA_1 i FIRMA_1',
            'Znacznik, że dane usunięto',
          ],
          [
            'Czy dane wrócą',
            'Tak, przywracasz je kluczem na swoim komputerze',
            'Nie, są usunięte na stałe',
          ],
          [
            'Jak nazywa to RODO',
            'Pseudonimizacja (art. 4 pkt 5)',
            'Anonimizacja, jeśli osoby nie da się już rozpoznać (motyw 26)',
          ],
          [
            'Do czego służy',
            'Streszczenie, tłumaczenie, przygotowanie odpowiedzi',
            'BIP, strona internetowa, udostępnienie na wniosek',
          ],
        ],
      },
    },
    {
      naglowek: 'Jakie błędy odsłaniają ukryte dane?',
      uwagi: [
        {
          tytul: 'Tekst zakryty zamiast usunięty',
          tekst:
            'Czarny prostokąt lub czarne tło zmieniają tylko wygląd. Dane można zaznaczyć i skopiować.',
        },
        {
          tytul: 'Ślady w pliku',
          tekst:
            'Nazwiska zostają w komentarzach, śledzonych zmianach, właściwościach dokumentu lub nazwie pliku.',
        },
        {
          tytul: 'Dane, które wynikają z treści',
          tekst:
            'Stanowisko, numer działki albo opis zdarzenia mogą wskazać osobę także bez nazwiska.',
        },
      ],
    },
  ],
  pytania: [
    {
      pytanie: 'Czy w BIP trzeba ukrywać nazwy firm?',
      odpowiedz:
        'Nie zawsze. RODO nie chroni danych osób prawnych, a nazwa spółki jest zwykle jawna. Ukrywa się informacje, które są tajemnicą przedsiębiorcy lub które chroni inny przepis. Decyzję podejmujesz przy konkretnym dokumencie.',
    },
    {
      pytanie: 'Czy trzeba ukryć nazwisko urzędnika lub wójta?',
      odpowiedz:
        'Prywatność nie ogranicza dostępu do informacji o osobach pełniących funkcje publiczne, jeśli mają związek z tą funkcją (art. 5 ust. 2). Dane prywatne, takie jak PESEL lub adres domowy, to osobna sprawa i zwykle trzeba je ukryć.',
    },
    {
      pytanie: 'Czy wystarczy zakryć tekst czarnym prostokątem?',
      odpowiedz:
        'Nie. Pod prostokątem narysowanym w Wordzie tekst nadal istnieje i można go skopiować, także po zapisaniu do PDF. Dane trzeba usunąć z pliku.',
    },
    {
      pytanie: 'Czy dokument z etykietami OSOBA_1 można opublikować?',
      odpowiedz:
        'Najpierw oceń, czy z reszty tekstu nie wynika, o kogo chodzi. Dopóki masz klucz, który łączy etykiety z danymi, jest to pseudonimizacja, a nie anonimizacja. Do publikacji lepiej przygotować wersję z danymi usuniętymi na stałe.',
    },
    {
      pytanie: 'Czy trzeba napisać, dlaczego dane ukryto?',
      odpowiedz:
        'Tak, jeśli wyłączasz jawność informacji w BIP. Podajesz zakres i podstawę prawną, kto wyłączył jawność, a przy prywatności lub tajemnicy przedsiębiorcy także w czyim interesie (art. 8 ust. 5).',
    },
  ],
  zrodla: [
    { tekst: 'Ustawa o dostępie do informacji publicznej, art. 5 i 8', adres: 'https://eli.gov.pl/api/acts/DU/2001/1198/text.html' },
    { tekst: 'RODO, rozporządzenie (UE) 2016/679', adres: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj?locale=pl' },
  ],
} satisfies TrescPoradnika;
