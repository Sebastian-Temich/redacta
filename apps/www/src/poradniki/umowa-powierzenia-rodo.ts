import type { TrescPoradnika } from './typy.ts';

export default {
  tytul: 'Umowa powierzenia RODO: co musi zawierać (art. 28)',
  opis:
    'Lista elementów umowy powierzenia z art. 28 RODO, częste błędy i odpowiedzi na pytania. Zobacz, co sprawdzić przed podpisaniem.',
  sciezka: 'Umowa powierzenia RODO',
  naglowek: 'Co musi zawierać umowa powierzenia danych osobowych?',
  odpowiedz:
    'Umowa powierzenia musi określać przedmiot, czas, charakter i cel przetwarzania, rodzaj danych, kategorie osób oraz prawa i obowiązki administratora. Musi też zawierać osiem zobowiązań podmiotu przetwarzającego z art. 28 ust. 3 lit. a–h RODO.',
  stanPrawny: 'grudzień 2026 r.',
  sekcje: [
    {
      naglowek: 'Elementy umowy powierzenia według art. 28 RODO',
      tabela: {
        nazwa: 'Elementy umowy powierzenia',
        kolumny: ['Element', 'Co ma wynikać z umowy', 'Przepis'],
        wiersze: [
          [
            'Opis przetwarzania',
            'Przedmiot, czas trwania, charakter i cel, rodzaj danych, kategorie osób, prawa i obowiązki administratora.',
            'art. 28 ust. 3',
          ],
          [
            'Udokumentowane polecenie',
            'Dane są przetwarzane tylko na polecenie administratora, także przy przekazywaniu poza EOG.',
            'art. 28 ust. 3 lit. a',
          ],
          [
            'Poufność',
            'Osoby z dostępem do danych zobowiązały się do zachowania tajemnicy.',
            'art. 28 ust. 3 lit. b',
          ],
          [
            'Bezpieczeństwo',
            'Podmiot przetwarzający stosuje środki wymagane przez art. 32.',
            'art. 28 ust. 3 lit. c',
          ],
          [
            'Podwykonawcy',
            'Potrzebna jest zgoda administratora, a podwykonawca przyjmuje te same obowiązki.',
            'art. 28 ust. 2, 3 lit. d i 4',
          ],
          [
            'Żądania osób',
            'Podmiot pomaga odpowiadać na wnioski, na przykład o dostęp lub usunięcie danych.',
            'art. 28 ust. 3 lit. e',
          ],
          [
            'Pomoc administratorowi',
            'Dotyczy bezpieczeństwa, zgłaszania naruszeń i oceny skutków.',
            'art. 28 ust. 3 lit. f',
          ],
          [
            'Koniec współpracy',
            'Dane są usuwane lub zwracane, zależnie od decyzji administratora.',
            'art. 28 ust. 3 lit. g',
          ],
          [
            'Audyt',
            'Podmiot udostępnia informacje i umożliwia kontrole.',
            'art. 28 ust. 3 lit. h',
          ],
        ],
      },
    },
    {
      naglowek: 'Jakie błędy zdarzają się w umowach powierzenia?',
      uwagi: [
        {
          tytul: '„Podmiot może korzystać z podwykonawców”',
          tekst:
            'Taki zapis pomija zgodę administratora. RODO wymaga zgody szczegółowej albo ogólnej, a przy ogólnej także informowania o zmianach.',
        },
        {
          tytul: '„Zawiadomi w rozsądnym terminie”',
          tekst:
            'Przepis mówi o zgłoszeniu bez zbędnej zwłoki. Ogólny termin utrudnia dotrzymanie 72 godzin na zgłoszenie do urzędu.',
        },
        {
          tytul: 'Nic o danych po zakończeniu umowy',
          tekst:
            'Bez tego zapisu nie wiadomo, czy dostawca ma dane oddać, czy usunąć, i co z kopiami.',
        },
      ],
      dopisek: {
        przed: 'Według ',
        odnosnik: { tekst: 'analizy Grant Thornton', adres: 'https://grantthornton.pl/wp-content/uploads/2026/02/Kto-placi-za-naruszenie-RODO-Grant-Thornton-2026.pdf' },
        po: ' powierzenie danych pojawiło się w 19% opublikowanych decyzji UODO o karach z 2025 roku (16 decyzji). Chodziło między innymi o niekompletne umowy i brak nadzoru nad wykonawcą.',
      },
    },
    {
      naglowek: 'Samodzielnie, w czacie AI czy z Redactą?',
      tabela: {
        nazwa: 'Porównanie sposobów sprawdzenia umowy',
        kolumny: ['', 'Z własną listą', 'W ogólnym czacie AI', 'Z Redactą'],
        wiersze: [
          [
            'Gdzie pracujesz',
            'W dokumencie i na osobnej liście',
            'W oknie czatu, do którego wklejasz tekst',
            'W Wordzie, w panelu obok dokumentu',
          ],
          [
            'Zakres sprawdzenia',
            'Taki, jak Twoja lista',
            'Zależy od pytania',
            'Stała lista wymagań z datą stanu prawnego',
          ],
          [
            'Przepis',
            'Szukasz samodzielnie',
            'Bywa podany, trzeba go zweryfikować',
            'Podany przy punkcie listy',
          ],
          [
            'Dane osobowe',
            'Zostają u Ciebie',
            'Trafiają do czatu, jeśli ich nie usuniesz',
            'Zanim tekst trafi do AI, zastępują je etykiety',
          ],
          [
            'Ślad po sprawdzeniu',
            'Własne notatki',
            'Historia rozmowy',
            'Raport PDF z decyzjami',
          ],
        ],
      },
    },
  ],
  pytania: [
    {
      pytanie: 'Czy umowa powierzenia musi być na papierze?',
      odpowiedz:
        'Nie. Art. 28 ust. 9 RODO dopuszcza formę pisemną, w tym elektroniczną.',
    },
    {
      pytanie: 'Kiedy umowa powierzenia nie jest potrzebna?',
      odpowiedz:
        'Gdy druga firma sama decyduje, po co i jak przetwarza dane, jest odrębnym administratorem. Liczy się to, kto faktycznie ustala cele i sposoby, a nie nazwa umowy.',
    },
    {
      pytanie: 'Czy zamiast umowy wystarczy regulamin dostawcy?',
      odpowiedz:
        'Tak, jeśli regulamin lub załącznik do niego wiąże dostawcę wobec Ciebie i zawiera wszystkie elementy z art. 28 ust. 3 RODO. Warto sprawdzić to punkt po punkcie.',
    },
    {
      pytanie: 'Jaka kara grozi za brak umowy powierzenia?',
      odpowiedz:
        'Za naruszenie art. 28 RODO grozi kara do 10 mln euro lub do 2% rocznego światowego obrotu, zależnie od tego, która kwota jest wyższa (art. 83 ust. 4). Dla urzędów i większości jednostek sektora finansów publicznych polska ustawa ustala limit 100 000 zł.',
    },
    {
      pytanie: 'W jakim czasie podmiot przetwarzający zgłasza naruszenie?',
      odpowiedz:
        'Bez zbędnej zwłoki po jego stwierdzeniu (art. 33 ust. 2). Administrator ma co do zasady 72 godziny na zgłoszenie do Prezesa UODO, dlatego strony często wpisują do umowy konkretną liczbę godzin.',
    },
  ],
  zrodla: [
    { tekst: 'RODO, rozporządzenie (UE) 2016/679', adres: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj?locale=pl' },
    { tekst: 'Ustawa o ochronie danych osobowych, art. 102', adres: 'https://eli.gov.pl/api/acts/DU/2019/1781/text/U/D20191781Lj.pdf' },
    { tekst: 'Grant Thornton: Kto płaci za naruszenie RODO, 2026', adres: 'https://grantthornton.pl/wp-content/uploads/2026/02/Kto-placi-za-naruszenie-RODO-Grant-Thornton-2026.pdf' },
  ],
} satisfies TrescPoradnika;
