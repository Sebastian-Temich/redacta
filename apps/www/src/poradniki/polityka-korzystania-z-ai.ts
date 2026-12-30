import type { TrescPoradnika } from './typy.ts';

export default {
  tytul: 'Polityka korzystania z AI: co powinna zawierać',
  opis:
    'Zasady korzystania z AI w firmie i urzędzie: narzędzia, dane, zakazy i nadzór. Podstawy w AI Act i RODO oraz odpowiedzi na pytania.',
  sciezka: 'Polityka korzystania z AI',
  naglowek: 'Co powinna zawierać polityka korzystania z AI?',
  odpowiedz:
    'Polityka korzystania z AI powinna wskazywać dozwolone narzędzia, dane, których nie wolno wpisywać, zakazane zastosowania, osobę sprawdzającą wyniki i sposób zgłaszania problemów. Łączy wymagania AI Act i RODO z codzienną pracą.',
  stanPrawny: 'grudzień 2026 r.',
  sekcje: [
    {
      naglowek: 'Elementy polityki AI w firmie i urzędzie',
      tabela: {
        nazwa: 'Elementy polityki korzystania z AI',
        kolumny: ['Element', 'Co ustalić', 'Podstawa'],
        wiersze: [
          [
            'Dozwolone narzędzia',
            'Lista narzędzi i kont oraz osoba, która zatwierdza nowe.',
            'decyzja organizacji',
          ],
          [
            'Dane, których nie wpisujemy',
            'Dane osobowe, dane wrażliwe, tajemnice i umowy z klauzulą poufności.',
            'art. 5, 6 i 9 RODO',
          ],
          [
            'Umowa z dostawcą',
            'Czy potrzebne jest powierzenie, gdzie są dane i czy służą do trenowania.',
            'art. 28 i 44 RODO',
          ],
          [
            'Zakazane zastosowania',
            'Na przykład rozpoznawanie emocji w miejscu pracy, poza wyjątkami.',
            'art. 5 AI Act',
          ],
          [
            'Wiedza pracowników',
            'Szkolenie dopasowane do zadań i narzędzi.',
            'art. 4 AI Act',
          ],
          [
            'Sprawdzanie wyników',
            'Kto czyta odpowiedź AI, zanim trafi do klienta lub do decyzji.',
            'decyzja organizacji, a przy systemach wysokiego ryzyka art. 26 AI Act',
          ],
          [
            'Informowanie o AI',
            'Kiedy odbiorca ma wiedzieć, że treść powstała z użyciem AI.',
            'art. 50 AI Act',
          ],
          [
            'Zgłaszanie problemów',
            'Co zrobić po wklejeniu danych przez pomyłkę.',
            'art. 33 RODO',
          ],
        ],
      },
    },
    {
      naglowek: 'Od czego zacząć?',
      uwagi: [
        {
          tytul: 'Zapytaj, kto czego używa',
          tekst:
            'Pracownicy często korzystają z AI na prywatnych kontach. Bez tej wiedzy polityka będzie opisywać inne narzędzia niż te w użyciu.',
        },
        {
          tytul: 'Pokaż przykłady',
          tekst:
            'Zasada „nie wpisuj danych osobowych” działa lepiej z przykładem pisma przed zmianą i po niej.',
        },
        {
          tytul: 'Wskaż jedną osobę',
          tekst:
            'Pracownik ma wiedzieć, kogo zapytać o nowe narzędzie i komu zgłosić pomyłkę.',
        },
      ],
      dopisek: {
        przed: 'W poradniku dla małych i średnich firm z sierpnia 2026 r. UODO radzi określić, jakie informacje wolno wpisywać do narzędzi AI, i przeszkolić użytkowników. Omawia go ',
        odnosnik: { tekst: 'Rzeczpospolita', adres: 'https://pro.rp.pl/abc-firmy/art45006251-kupujesz-narzedzie-ai-uodo-wskazuje-co-trzeba-zrobic-aby-korzystac-z-niego-zgodnie-z-prawem' },
        po: '.',
      },
    },
  ],
  pytania: [
    {
      pytanie: 'Czy polityka korzystania z AI jest obowiązkowa?',
      odpowiedz:
        'AI Act nie wymaga dokumentu o takiej nazwie. Nakłada jednak na organizacje obowiązki, na przykład wspieranie wiedzy pracowników o AI. Polityka pomaga je wykonać i pokazać, że ustalono zasady.',
    },
    {
      pytanie: 'Czy pracownik może wkleić dane osobowe do ChatGPT?',
      odpowiedz:
        'Tylko wtedy, gdy organizacja na to pozwala, ma podstawę prawną i ustaliła warunki z dostawcą. Jeśli narzędzie przetwarza dane w imieniu organizacji, może być potrzebna umowa powierzenia. Bezpieczniej usunąć lub zastąpić dane przed wklejeniem.',
    },
    {
      pytanie: 'Od kiedy obowiązuje AI Act?',
      odpowiedz:
        'Obowiązuje etapami. Zakazy z art. 5 i przepis o wiedzy pracowników stosuje się od 2 lutego 2025 r., a obowiązki przejrzystości z art. 50 od 2 sierpnia 2026 r. Wymagania dla systemów wysokiego ryzyka przesunięto na 2 grudnia 2027 r. i 2 sierpnia 2028 r.',
    },
    {
      pytanie: 'Czy AI Act dotyczy firmy, która tylko używa ChatGPT?',
      odpowiedz:
        'Tak, w ograniczonym zakresie. Organizacja używająca systemu AI w pracy jest „podmiotem stosującym”. Dotyczą jej między innymi art. 4 i 5, a w niektórych przypadkach także art. 50.',
    },
    {
      pytanie: 'Czy etykiety zamiast danych rozwiązują problem RODO?',
      odpowiedz:
        'Nie w pełni. Etykiety zmniejszają ryzyko, ale z reszty tekstu nadal może wynikać, o kogo chodzi. Dlatego potrzebne są też zasady i zgoda organizacji na dane narzędzie.',
    },
  ],
  zrodla: [
    { tekst: 'AI Act, rozporządzenie (UE) 2024/1689', adres: 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj?locale=pl' },
    { tekst: 'Zmiany w AI Act, rozporządzenie (UE) 2026/1744', adres: 'https://eur-lex.europa.eu/eli/reg/2026/1744/oj' },
    { tekst: 'RODO, rozporządzenie (UE) 2016/679', adres: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj?locale=pl' },
    { tekst: 'Omówienie poradnika UODO, Rzeczpospolita, sierpień 2026', adres: 'https://pro.rp.pl/abc-firmy/art45006251-kupujesz-narzedzie-ai-uodo-wskazuje-co-trzeba-zrobic-aby-korzystac-z-niego-zgodnie-z-prawem' },
  ],
} satisfies TrescPoradnika;
