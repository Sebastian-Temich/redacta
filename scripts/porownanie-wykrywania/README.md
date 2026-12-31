# Porównanie wykrywania danych: reguły, model, oba razem

Pomiar do decyzji, czy Redacta dołącza model (karta W-09, Z4, Z5, Z8). Nie jest częścią żadnej aplikacji: `onnxruntime-web`
i `@huggingface/tokenizers` są tylko w `devDependencies` katalogu głównego. Wszystko działa lokalnie, żaden tekst nie
wychodzi z komputera.

## Uruchomienie

```sh
pnpm porownanie
```

| Opcja | Znaczenie |
|---|---|
| `--model KATALOG` | katalog modelu, domyślnie `build/materialy/model-herbert` (poza gitem) |
| `--tylko-zestawy` | bez umów |
| `--bez-pamieci` | liczy model od nowa, bez zapisanych odpowiedzi z `build/porownanie-wykrywania/pamiec` |

Polecenie sprawdza skrót modelu, wypisuje tabele i zapisuje `wynik.json` oraz `szczegoly.json` (każde pominięcie i alarm)
w `build/porownanie-wykrywania/`. „Skrót wyniku” na końcu jest taki sam przy każdym uruchomieniu na tych samych danych.
Bez modelu polecenie kończy się błędem z opisem, czego brakuje. `pnpm test` i CI modelu nie potrzebują.

`pnpm porownanie:koszt` mierzy rozmiar pobrania, czas startu, umowę 60-stronicową na jednym wątku i pamięć. Trwa kilka
minut; w tym czasie nie uruchamiaj innych ciężkich programów. Inny katalog modelu podajesz jako jedyny argument.

`node scripts/porownanie-wykrywania/lagodnie.ts` liczy dodatkowo, ile osób zostaje na umowach, gdy samo imię albo inicjał nie
jest pominięciem. To sprawdzenie wniosku, a nie główny wynik.

Wyniki i wnioski: `docs/04-plan/porownanie-wykrywania.md`.

Model: `lexedit/herbert-polish-legal-ner` (Hugging Face), rewizja `3b0f37e527cd65f863dde911ab908da6b3b2534a`, potrzebne
pliki: `onnx/model_quantized.onnx`, `tokenizer.json`, `tokenizer_config.json`, `config.json`. Autor: lexedit
(<https://lexedit.ai>), CC BY 4.0, na podstawie HerBERT (Allegro, `allegro/herbert-base-cased`, CC BY 4.0).

## Warianty

- **A, same reguły:** Let It Be 0.8.0 (`let-it-be/`, Apache 2.0) z propagacją nazwisk i nazw firm.
- **B, sam model:** próg osoby z `ustalenia.ts`, całe słowa. Miejsc publicznych, dat i kwot model nie ukrywa.
- **C, oba razem:** suma A i B, jedna pozycja na miejsce. Z modelu odpadają „numery” bez cyfr albo z ukośnikiem i „osoby” bez
  wielkiej litery. Nazwiska znalezione przez model są szukane w dalszych wystąpieniach i odmianie.

Próg i łączenie wybrano na zestawach 1–5 (`node scripts/porownanie-wykrywania/strojenie.ts`) i zapisano w `ustalenia.ts` przed
pierwszym pomiarem na umowach. Po nim niczego nie stroimy.

## Dane

- `let-it-be/ewaluacja/`: pięć zestawów autorów Let It Be, zmyślone dane.
- `umowy/`: 24 fikcyjne umowy napisane przez model językowy, który nie znał reguł ani mierzonego modelu. Reguły oznaczania są w
  `umowy/README.md` (jego sekcja „Narzędzia” dotyczy skryptów autora, których nie ma w repo). Umów nie używamy do
  poprawiania reguł ani progu, bo przestałyby być niezależnym sprawdzianem.

## Zasady liczenia

- Miejsce jest ukryte, gdy zniknęło z niego wszystko, co wskazuje osobę, firmę, adres albo numer. Mogą zostać tytuły („adw.”),
  forma prawna („sp. z o.o.”) i słowa pospolite („ul.”). Gdy zostało coś więcej, miejsce jest „ukryte tylko częściowo” i liczy się
  jako pominięte.
- Adres, z którego została tylko nazwa miejscowości (ulica, numery i kod zniknęły), ma osobny wiersz.
- Osoba w dokumencie jest pominięta, gdy zostało choć jedno jej wystąpienie. W umowach wystąpienia
  przypisano do osób ręcznie (`osoby-w-umowach.json`), w zestawach robi to `osoby.ts` (odmiana, kolejność imienia i nazwiska, rodzaj).
  Przypisanie jest takie samo dla każdego wariantu. W zestawach dokumentem jest jeden fragment.
- Fałszywy alarm to każdy ciągły fragment ukryty poza oznaczeniami, także gdy ta sama pozycja obejmuje oznaczoną daną („pani” w „pani
  Nowak”). Sama interpunkcja się nie liczy.
- Przedziały ufności: Wilson, 95%.

Ustalone z orkiestratorem przed pomiarem na umowach:

1. Numer z błędną sumą kontrolną (`_ZLY`), którego narzędzie nie ukryło, to błąd narzędzia (W-09, R10). Ma osobny wiersz i
   wlicza się do sumy numerów.
2. Ukrycie samej miejscowości poza adresem ma osobny wiersz i nie jest fałszywym alarmem.
3. Daty urodzenia i numery działek nie są oznaczone. Ich ukrycie ma osobny wiersz i nie jest fałszywym alarmem.
4. Nazwisko przedsiębiorcy użyte samo to OSOBA, a w nazwie działalności jest częścią FIRMY.
5. NIE to próbka miejsc, których ukryć nie wolno. Zjedzone NIE mają osobny wiersz, a każde inne ukryte miejsce bez
   oznaczenia to fałszywy alarm, z wyjątkiem punktów 2 i 3.
