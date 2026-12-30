import type { TrescPoradnika } from './typy.ts';

export default {
  tytul: 'Jak sprawdzić dokument pod kątem RODO i AI Act',
  opis:
    'Jakich informacji o danych osobowych i AI szukać w umowie, regulaminie lub procedurze. Tabela z przepisami i odpowiedzi na pytania.',
  sciezka: 'Dokument pod kątem RODO i AI Act',
  naglowek: 'Jak sprawdzić dokument pod kątem RODO i AI Act?',
  odpowiedz:
    'Ustal, czy dokument mówi o danych osobowych lub o AI. Jeśli tak, sprawdź, czy wiadomo, kto odpowiada za dane, po co i jak długo je przetwarza, a przy AI także do czego służy narzędzie i kto sprawdza wynik.',
  stanPrawny: 'grudzień 2026 r.',
  sekcje: [
    {
      naglowek: 'Czego szukać w dokumencie?',
      tabela: {
        nazwa: 'Czego szukać w dokumencie',
        kolumny: ['Informacja', 'Na jakie pytanie odpowiada', 'Podstawa'],
        wiersze: [
          [
            'Administrator',
            'Kto decyduje o danych i jak się z nim skontaktować?',
            'art. 13 ust. 1 lit. a RODO',
          ],
          [
            'Cel i podstawa prawna',
            'Po co dane są potrzebne i na jakiej podstawie są przetwarzane?',
            'art. 5, 6 i 13 RODO',
          ],
          [
            'Okres przechowywania',
            'Jak długo dane będą przechowywane?',
            'art. 5 ust. 1 lit. e, art. 13 ust. 2 lit. a RODO',
          ],
          [
            'Odbiorcy',
            'Komu dane są przekazywane? Czy z tą firmą jest umowa powierzenia?',
            'art. 13 ust. 1 lit. e i art. 28 RODO',
          ],
          [
            'Prawa osób',
            'Czy osoba dowie się, jakie ma prawa i jak z nich skorzystać?',
            'art. 12–22 RODO',
          ],
          [
            'Zastosowanie AI',
            'Jakie narzędzie jest używane i do czego?',
            'dobra praktyka',
          ],
          [
            'Sprawdzanie wyniku AI',
            'Kto sprawdza wynik, zanim ktoś go użyje?',
            'dobra praktyka, a przy systemach wysokiego ryzyka art. 26 AI Act',
          ],
          [
            'Informacja o AI',
            'Czy ludzie dowiedzą się, że rozmawiają z AI?',
            'art. 50 AI Act',
          ],
        ],
      },
    },
    {
      naglowek: 'Na co zwrócić szczególną uwagę?',
      uwagi: [
        {
          tytul: 'Dane o zdrowiu lub karalności',
          tekst:
            'Takie dane wymagają osobnej podstawy. Sprawdź, czy są konieczne i czy dokument ją wskazuje (art. 9 i 10 RODO).',
        },
        {
          tytul: 'Dane poza EOG',
          tekst:
            'Dostawca chmury lub narzędzia AI może przekazywać dane poza Europejski Obszar Gospodarczy. Potrzebne są wtedy podstawa i zabezpieczenia (art. 44–49 RODO).',
        },
        {
          tytul: 'Decyzje bez udziału człowieka',
          tekst:
            'Jeśli system sam ocenia osobę, sprawdź, czy może ona zakwestionować wynik (art. 22 RODO).',
        },
      ],
    },
    {
      naglowek: 'Przegląd ogólny a lista szczegółowa',
      tabela: {
        nazwa: 'Przegląd ogólny i lista szczegółowa',
        kolumny: ['', 'Przegląd ogólny', 'Lista szczegółowa'],
        wiersze: [
          [
            'Do czego służy',
            'Dowolny dokument',
            'Dokument, dla którego przepis wymaga konkretnych zapisów',
          ],
          [
            'Co pokazuje',
            'Informacje, których nie znaleziono, i miejsca wymagające uwagi',
            'Brakujące zapisy, a przy nich propozycję tekstu',
          ],
          [
            'Przykład',
            'Regulamin rekrutacji, umowa z dostawcą IT, procedura',
            'Umowa powierzenia, art. 28 RODO',
          ],
        ],
      },
    },
  ],
  pytania: [
    {
      pytanie: 'Czy każdy dokument musi mieć zapisy o RODO?',
      odpowiedz:
        'Nie. RODO ma znaczenie, gdy dokument wiąże się z przetwarzaniem danych osobowych. Zamówienie mebli zwykle nie potrzebuje osobnej klauzuli, a regulamin rekrutacji już tak.',
    },
    {
      pytanie: 'Czy informacje muszą być w tym samym dokumencie?',
      odpowiedz:
        'Nie zawsze. Klauzula informacyjna może być osobnym dokumentem, jeśli osoba ją dostanie. Dlatego brak w jednym pliku to sygnał do sprawdzenia, a nie dowód naruszenia.',
    },
    {
      pytanie: 'Kiedy dokument trzeba przejrzeć pod kątem AI Act?',
      odpowiedz:
        'Gdy opisuje używanie AI, na przykład chatbota dla klientów, wstępną ocenę kandydatów albo zasady pracy z ChatGPT. Obowiązki zależą od zastosowania i roli organizacji.',
    },
    {
      pytanie: 'Kiedy oprócz przeglądu potrzebna jest dokładna lista?',
      odpowiedz:
        'Gdy przepis wymaga konkretnych zapisów. Tak jest z umową powierzenia (art. 28 RODO) i klauzulą informacyjną (art. 13 i 14 RODO).',
    },
    {
      pytanie: 'Czy przegląd potwierdza zgodność z prawem?',
      odpowiedz:
        'Nie. Pokazuje, czego nie znaleziono i na co zwrócić uwagę. Ocena zależy od okoliczności, których w dokumencie może nie być, dlatego należy do człowieka.',
    },
  ],
  zrodla: [
    { tekst: 'RODO, rozporządzenie (UE) 2016/679', adres: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj?locale=pl' },
    { tekst: 'AI Act, rozporządzenie (UE) 2024/1689', adres: 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj?locale=pl' },
    { tekst: 'Zmiany w AI Act, rozporządzenie (UE) 2026/1744', adres: 'https://eur-lex.europa.eu/eli/reg/2026/1744/oj' },
  ],
} satisfies TrescPoradnika;
