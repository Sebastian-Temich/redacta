# Dane list: eksport, import i dodanie z pliku

| Polecenie | Do czego |
|---|---|
| `pnpm dane:eksport` | Zapisuje przepisy, listy i dokumenty testowe do nowego pliku w `REDACTA_DANE_DIR` |
| `pnpm dane:import` | Odtwarza eksport w nowej, pustej bazie |
| `pnpm dane:dodaj --plik ŚCIEŻKA` | Dodaje jedną listę z pliku do działającej bazy, jako szkic |

Wszystkie trzy działają tylko na lokalnej bazie tego komputera. Pliki mają treść list, więc trzymaj je poza repozytorium:
to repo jest publiczne.

## Dodanie listy z pliku

Przed pierwszym wczytaniem zrób [kopię bazy](../../docs/07-realizacja/kopia-bazy.md). Potem:

```bash
pnpm dane:dodaj --plik ŚCIEŻKA --sprawdz    # sprawdza plik i liczy zmiany, niczego nie zapisuje
pnpm dane:dodaj --plik ŚCIEŻKA              # zapisuje
```

- Powstaje szkic nowej listy albo nowej wersji istniejącej. Klienci pracują dalej na obowiązującej wersji. Testy i
  publikacja są w panelu ISKT. Szkic z pliku nie ma autora, więc panel traktuje go jak własny: publikacja wymaga
  uzasadnienia i włączonego zatwierdzania własnych szkiców.
- Brakujące regulacje, przepisy i dokumenty testowe są dodawane. Te, które już są w bazie, zostają bez zmian.
- Wszystko dzieje się w jednej transakcji. Po każdym błędzie baza jest taka jak przed poleceniem.
- Ponowienie z tym samym plikiem niczego nie dubluje, także gdy szkic był już zmieniony albo opublikowany w panelu.
- Gdy lista ma już inny szkic, polecenie odmawia i go nie nadpisuje.
- W dzienniku panelu ISKT wczytanie nie ma osoby, a panel podpisuje takie wpisy „konto usunięte”.

### Kształt pliku

JSON w UTF-8. Przykład jest zmyślony:

```json
{
  "format": 1,
  "lista": { "id": "regulamin_boiska", "nazwa": "Regulamin boiska", "rodzaj": "szczegolowa" },
  "powod": "Pierwsza treść z pliku",
  "regulacje": [
    {
      "nazwa": "Przykładowe zasady gry",
      "numer": "PRZYKŁAD/1",
      "zrodlo": "https://zasady.example/gra",
      "przepisy": [
        { "klucz": "pkt-1", "oznaczenie": "pkt 1", "tresc": "Przykładowa treść punktu 1.", "od": "2026-01-01", "do": null },
        { "klucz": "pkt-2", "oznaczenie": "pkt 2", "tresc": "Przykładowa treść punktu 2.", "od": "2026-01-01" }
      ]
    }
  ],
  "tresc": {
    "nazwa": "Regulamin boiska",
    "stan_prawny": "2026-01-01",
    "rozpoznanie": {
      "tytul": ["regulamin boiska"],
      "tresc": ["murawa boiska", "szatni* gości", "gwizdek sędziego"]
    },
    "zastepuje": ["przyklad-opiekun"],
    "punkty": [
      {
        "id": "obuwie",
        "nazwa": "Obuwie",
        "pytanie": "Czy regulamin mówi, w jakim obuwiu wolno grać?",
        "podstawa": "Przykładowe zasady gry, pkt 1 i 2",
        "waga": "istotny",
        "frazy": ["obuwi* sportow*"],
        "zalecenie": "Przykładowe zalecenie: dopisz rodzaj obuwia.",
        "warunek": "Przykładowy warunek: regulamin podaje rodzaj obuwia.",
        "wzor": "Na boisku wolno grać w obuwiu sportowym.",
        "przepisy": ["pkt-1", "pkt-2"]
      }
    ]
  },
  "dokumenty": [
    {
      "nazwa": "Regulamin przykładowy",
      "fikcyjna": true,
      "tekst": "Regulamin boiska\nNa boisku wolno grać w obuwiu sportowym.",
      "oczekiwane": { "obuwie": "jest" },
      "oczekiwany_rodzaj": "pewna"
    }
  ]
}
```

| Pole | Zasady |
|---|---|
| `lista.id` | Małe litery, cyfry i `_`. Nowe id zakłada listę, a istniejące dodaje jej wersję. Panel tworzy id z nazwy: „Umowa powierzenia” to `umowa_powierzenia` |
| `lista.nazwa`, `lista.rodzaj` | Takie same jak w bazie, gdy lista już istnieje. Rodzaj: `szczegolowa` (domyślnie) albo `ogolna` |
| `powod` | Opcjonalny powód zmiany, 5–500 znaków |
| `regulacje` | Każda regulacja i każdy przepis, do których odwołują się punkty, także te z bazy. Regulację poznajemy po numerze i nazwie, a przepis po oznaczeniu, treści i datach |
| `klucz` przepisu | Nazwa używana tylko w tym pliku. Punkt wymienia klucze w `przepisy`, co najmniej jeden |
| `tresc` | Pola i limity jak w edytorze szkicu |
| `dokumenty` | Opcjonalne, wyłącznie z fikcyjnymi danymi. `oczekiwane`: `jest` albo `brak`; `oczekiwany_rodzaj`: `pewna`, `mozliwa` albo `brak` |

Przegląd ogólny (`"rodzaj": "ogolna"`) ma w `tresc` pole `sygnaly`, a w każdym punkcie `rodzaj` i `sygnal`. Nie ma
`rozpoznanie`, `zastepuje` ani wagi `krytyczny`. Jego dokumenty mają wyniki `pokazany` albo `ukryty` i nie mają
`oczekiwany_rodzaj`. Pełny zmyślony przykład treści: `packages/silnik/dane/lista-ogolna-przykladowa.json` (do pliku trzeba
dopisać `przepisy` w punktach).

### Uzupełnienie istniejącej listy

Zamiast `regulacje` i `tresc` plik może mieć `uzupelnij`. Punkty kopiujemy wtedy z obowiązującej wersji, a plik podaje
tylko to, co dochodzi:

```json
{
  "format": 1,
  "lista": { "id": "umowa_klubowa", "nazwa": "Umowa klubowa" },
  "uzupelnij": {
    "rozpoznanie": { "tytul": ["umowa klubowa"], "tresc": [] },
    "zastepuje": ["przyklad-opiekun"],
    "oczekiwany_rodzaj": [{ "dokument": "Umowa przykładowa A", "rodzaj": "pewna" }]
  },
  "dokumenty": [
    {
      "nazwa": "Zaproszenie przykładowe",
      "fikcyjna": true,
      "tekst": "Zapraszamy na mecz.",
      "oczekiwane": {},
      "oczekiwany_rodzaj": "brak"
    }
  ]
}
```

Każda część jest opcjonalna, ale co najmniej jedna musi być. `rozpoznanie` i `zastepuje` tworzą szkic nowej wersji i
zastępują w nim całe pole. `oczekiwany_rodzaj` wypełnia tylko puste pola w istniejących dokumentach testowych, a inny
wpisany już rodzaj daje odmowę. Lista musi mieć obowiązującą wersję i nie może mieć szkicu.

### Błędy

Komunikat podaje miejsce i kod, bez treści pliku. Elementy liczymy od zera, więc `tresc.punkty[2].frazy[0]` to pierwsza
fraza trzeciego punktu, a `dokumenty[0].oczekiwane[1]` to drugi wynik pierwszego dokumentu. `?` stoi w miejscu nazwy, której
nie ma w schemacie.

| Kod | Co zrobić |
|---|---|
| `brak`, `dlugosc`, `format`, `nieznane`, `powtorzone`, `daty` | Popraw wskazane pole |
| `json`, `kodowanie`, `znak_zerowy` | Popraw zapis całego pliku |
| `nieznany_przepis`, `zastapiony_punkt`, `nie_znaleziono` | Popraw odwołanie: wskazanego przepisu, punktu, dokumentu albo listy nie ma |
| `inna_nazwa`, `inny_rodzaj`, `inny_przepis`, `inny_dokument`, `rodzaj_wpisany` | W bazie jest już coś innego. Popraw plik albo wpis w panelu ISKT |
| `niejednoznaczna`, `niejednoznaczny` | W bazie jest kilka takich samych wpisów. Zmień nazwę jednego w panelu ISKT |
| `szkic_istnieje` | Dokończ szkic w panelu ISKT |
| `przeglad_istnieje` | Podaj id istniejącego przeglądu ogólnego |
| `brak_wersji`, `zaplanowana_wersja`, `niepoprawna_wersja` | Uzupełnić można tylko listę z poprawną obowiązującą wersją i bez zaplanowanej |

### Cofnięcie

- **Zostaw szkic.** Klienci go nie widzą, dopóki nikt go nie opublikuje. Panel ISKT nie ma dziś usuwania szkicu.
- **Popraw szkic w panelu ISKT**, gdy lista ma zostać, ale z inną treścią. Dopóki szkic istnieje, polecenie nie wczyta
  dla tej listy innej wersji.
- **Przywróć kopię bazy**, gdy szkic, przepisy i dokumenty mają zniknąć. Cofa to także wszystkie inne zmiany zapisane po
  zrobieniu kopii. Nie używaj do tego resetu bazy: kasuje konta i organizacje.
