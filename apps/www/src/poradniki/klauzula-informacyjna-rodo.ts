import type { TrescPoradnika } from './typy.ts';

export default {
  tytul: 'Klauzula informacyjna RODO: co musi zawierać',
  opis:
    'Elementy klauzuli informacyjnej z art. 13 i 14 RODO w jednej tabeli. Kiedy ją podać, czy trzeba podpisu i na co uważać we wzorach.',
  sciezka: 'Klauzula informacyjna RODO',
  naglowek: 'Co musi zawierać klauzula informacyjna RODO?',
  odpowiedz:
    'Klauzula informacyjna mówi, kto przetwarza dane, w jakim celu i na jakiej podstawie, komu je przekazuje, jak długo je trzyma i jakie prawa ma osoba. Pełną listę zawierają art. 13 i 14 RODO.',
  stanPrawny: 'grudzień 2026 r.',
  sekcje: [
    {
      naglowek: 'Elementy klauzuli informacyjnej',
      tabela: {
        nazwa: 'Elementy klauzuli informacyjnej',
        kolumny: ['Element', 'Co trzeba podać', 'Przepis'],
        wiersze: [
          [
            'Administrator',
            'Nazwa i dane kontaktowe, a jeśli jest, także przedstawiciel.',
            'art. 13 ust. 1 lit. a',
          ],
          [
            'Inspektor ochrony danych',
            'Dane kontaktowe, jeśli został wyznaczony.',
            'art. 13 ust. 1 lit. b',
          ],
          [
            'Cel i podstawa prawna',
            'Po co przetwarzasz dane i na podstawie którego przepisu.',
            'art. 13 ust. 1 lit. c',
          ],
          [
            'Uzasadniony interes',
            'Jaki to interes, jeśli na nim opierasz przetwarzanie.',
            'art. 13 ust. 1 lit. d',
          ],
          [
            'Odbiorcy',
            'Odbiorcy danych lub ich kategorie.',
            'art. 13 ust. 1 lit. e',
          ],
          [
            'Przekazanie poza EOG',
            'Informacja o zamiarze i zabezpieczeniach, jeśli dotyczy.',
            'art. 13 ust. 1 lit. f',
          ],
          [
            'Okres przechowywania',
            'Konkretny czas albo kryteria jego ustalania.',
            'art. 13 ust. 2 lit. a',
          ],
          [
            'Prawa osoby',
            'Dostęp, sprostowanie, usunięcie, ograniczenie, sprzeciw i przenoszenie danych.',
            'art. 13 ust. 2 lit. b',
          ],
          [
            'Cofnięcie zgody',
            'Prawo do cofnięcia, jeśli podstawą jest zgoda.',
            'art. 13 ust. 2 lit. c',
          ],
          [
            'Skarga',
            'Prawo do skargi do Prezesa UODO.',
            'art. 13 ust. 2 lit. d',
          ],
          [
            'Czy podanie jest obowiązkowe',
            'Z czego wynika obowiązek i co się stanie bez podania danych.',
            'art. 13 ust. 2 lit. e',
          ],
          [
            'Decyzje automatyczne',
            'Informacja o profilowaniu i zasadach, jeśli dotyczy.',
            'art. 13 ust. 2 lit. f',
          ],
          [
            'Źródło i kategorie danych',
            'Tylko gdy dane pochodzą z innego źródła niż ta osoba.',
            'art. 14 ust. 1 lit. d i ust. 2 lit. f',
          ],
        ],
      },
    },
    {
      naglowek: 'Na co uważać w gotowym wzorze?',
      uwagi: [
        {
          tytul: 'Podstawa niepasująca do celu',
          tekst:
            'Wzór wskazuje zgodę, a dane są potrzebne do umowy albo obowiązku z ustawy. Osoba dostaje wtedy mylącą informację o swoich prawach.',
        },
        {
          tytul: '„Przez okres wymagany prawem”',
          tekst:
            'Taki zapis niewiele mówi. Podaj czas albo kryterium, na przykład okres z przepisów podatkowych.',
        },
        {
          tytul: 'Nieaktualny inspektor lub adres',
          tekst:
            'Kopiowana klauzula często ma dane osoby, która już nie pracuje. Ustal, kto odpowiada za aktualizację.',
        },
      ],
    },
  ],
  pytania: [
    {
      pytanie: 'Kiedy trzeba podać klauzulę informacyjną?',
      odpowiedz:
        'Gdy zbierasz dane od samej osoby, w momencie ich zbierania (art. 13). Gdy masz je z innego źródła, najpóźniej w ciągu miesiąca, a jeśli wcześniej kontaktujesz się z tą osobą lub ujawniasz dane, to najpóźniej wtedy (art. 14).',
    },
    {
      pytanie: 'Czy osoba musi podpisać klauzulę informacyjną?',
      odpowiedz:
        'Nie. RODO wymaga przekazania informacji, a nie podpisu. Musisz jednak umieć wykazać, że informacja została przekazana.',
    },
    {
      pytanie: 'Czy klauzula informacyjna to zgoda?',
      odpowiedz:
        'Nie. Klauzula informuje, a zgoda jest jedną z podstaw przetwarzania. Jeśli dane są potrzebne na przykład do wykonania umowy, zgoda zwykle nie jest potrzebna.',
    },
    {
      pytanie: 'Czym różni się art. 13 od art. 14 RODO?',
      odpowiedz:
        'Art. 13 dotyczy danych zebranych od osoby, której dotyczą. Art. 14 dotyczy danych z innego źródła i dodatkowo wymaga podania kategorii danych oraz ich źródła.',
    },
    {
      pytanie: 'Czy jedna klauzula wystarczy do wszystkiego?',
      odpowiedz:
        'Zwykle nie. Rekrutacja, monitoring i obsługa klienta mają inne cele, podstawy i okresy przechowywania, więc potrzebują osobnych informacji.',
    },
  ],
  zrodla: [
    { tekst: 'RODO, rozporządzenie (UE) 2016/679', adres: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj?locale=pl' },
  ],
} satisfies TrescPoradnika;
