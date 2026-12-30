/**
 * #108: gdzie stoi zapytanie do lokalnego API. Serwer deweloperski mierzy każde zapytanie do /api, a wolne i te bez
 * odpowiedzi zapisuje do pliku, który po teście czyta e2e/pomoc/wolne-zapytania.ts. Log CI jest publiczny, więc pomiar
 * ma tylko metodę, ścieżkę bez parametrów i czasy, a każdy wiersz przechodzi przez `zaslon`.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { logKontenera, oknaZapytan, wybierzWiersze, zaslon } from './diagnostyka-obciazenia.ts';

/** Od tego czasu zapytanie jest wolne. */
export const PROG_MS = 2_000;

/** Nazwa zmiennej ze ścieżką pliku pomiarów. Ustawia ją playwright.config.ts; bez niej serwer niczego nie zapisuje. */
export const ZMIENNA_PLIKU = 'REDACTA_POMIAR_API';

/** Czasy etapów w ms od przyjęcia zapytania. Brak pola: etap nie nastąpił. */
export interface PomiarZapytania {
  id: string;
  metoda: string;
  sciezka: string;
  /** Przyjęcie przez serwer deweloperski, w ms od 1970 r. */
  przyjecie: number;
  polaczenie?: number;
  /** Połączenie z bramką zostało po poprzednim zapytaniu. */
  ponowne?: boolean;
  wyslane?: number;
  pierwszyBajt?: number;
  kod?: number;
  koniec?: number;
  /** `trwa`: wpis po przekroczeniu progu, zanim zapytanie się skończyło. */
  stan: 'trwa' | 'odeslane' | 'przerwane';
}

export interface Pomiar {
  polaczenie(ponowne: boolean): void;
  wyslane(): void;
  pierwszyBajt(kod: number): void;
  koniec(odeslane: boolean): void;
}

let numer = 0;

export function rozpocznijPomiar(
  metoda: string,
  sciezka: string,
  zapisz: (p: PomiarZapytania) => void,
): Pomiar {
  const p: PomiarZapytania = {
    id: `${process.pid}-${++numer}`,
    metoda,
    sciezka: zaslon(sciezka.split('?')[0]!),
    przyjecie: Date.now(),
    stan: 'trwa',
  };
  const poczatek = performance.now();
  const uplynelo = () => Math.round(performance.now() - poczatek);
  // Wpis już w trakcie: czerwony test może się skończyć przed zapytaniem.
  const zegar = setTimeout(() => zapisz({ ...p }), PROG_MS);
  zegar.unref();
  return {
    polaczenie(ponowne) {
      p.polaczenie = uplynelo();
      p.ponowne = ponowne;
    },
    wyslane() {
      p.wyslane = uplynelo();
    },
    pierwszyBajt(kod) {
      p.pierwszyBajt = uplynelo();
      p.kod = kod;
    },
    koniec(odeslane) {
      clearTimeout(zegar);
      p.koniec = uplynelo();
      p.stan = odeslane ? 'odeslane' : 'przerwane';
      if (p.koniec > PROG_MS || !odeslane || p.pierwszyBajt === undefined) zapisz({ ...p });
    },
  };
}

/** Zapis synchroniczny: Playwright kończy serwer sygnałem, a wpis ma być w pliku przed raportem z testu. */
export const zapisDoPliku = (plik: string) => (p: PomiarZapytania) => appendFileSync(plik, `${JSON.stringify(p)}\n`);

/** Nowe wpisy od poprzedniego odczytu. Późniejszy wpis o tym samym zapytaniu zastępuje wcześniejszy. */
export function czytnikPomiarow(plik: string): () => PomiarZapytania[] {
  let przeczytane = 0;
  return () => {
    let tresc: Buffer;
    try {
      tresc = readFileSync(plik);
    } catch {
      return [];
    }
    // Ostatni wiersz bez znaku nowej linii jeszcze się zapisuje.
    const koniec = tresc.lastIndexOf('\n') + 1;
    const wiersze = tresc.subarray(przeczytane, koniec).toString('utf8').split('\n').filter(Boolean);
    przeczytane = koniec;
    const poId = new Map<string, PomiarZapytania>();
    for (const w of wiersze) {
      const p = JSON.parse(w) as PomiarZapytania;
      poId.set(p.id, p);
    }
    return [...poId.values()].sort((a, b) => a.przyjecie - b.przyjecie);
  };
}

/** Co wynika z samych czasów. Bramkę od funkcji odróżniają dopiero logi z tego samego czasu. */
function gdzie(p: PomiarZapytania): string {
  if (p.polaczenie === undefined) return 'brak połączenia z bramką';
  if (p.pierwszyBajt === undefined) {
    return p.wyslane === undefined ? 'zapytanie nie wyszło w całości do bramki' : 'bramka albo funkcja nie zaczęła odpowiedzi';
  }
  if (p.koniec === undefined || p.stan === 'przerwane') return 'odpowiedź zaczęta, ale nieskończona';
  // Odpowiedź może przyjść przed końcem wysyłania, np. odmowa przy dużej treści.
  const wyslane = Math.min(Math.max(p.wyslane ?? p.pierwszyBajt, p.polaczenie), p.pierwszyBajt);
  const etapy: [number, string][] = [
    [p.polaczenie, 'łączenie z bramką'],
    [wyslane - p.polaczenie, 'wysyłanie zapytania do bramki'],
    [p.pierwszyBajt - wyslane, 'czekanie na bramkę albo funkcję'],
    [p.koniec - p.pierwszyBajt, 'odsyłanie odpowiedzi'],
  ];
  return `najdłużej: ${etapy.sort((a, b) => b[0] - a[0])[0]![1]}`;
}

export function opiszPomiar(p: PomiarZapytania): string {
  const czas = (ms: number | undefined) => (ms === undefined ? 'brak' : `po ${ms} ms`);
  const polaczenie = p.polaczenie === undefined ? '' : p.ponowne ? ' (użyte ponownie)' : ' (nowe)';
  const kod = p.kod === undefined ? '' : ` (${p.kod})`;
  const koniec = p.stan === 'przerwane' ? ' (przerwane przed końcem odpowiedzi)' : '';
  return zaslon(
    `${p.metoda} ${p.sciezka}: przyjęte ${new Date(p.przyjecie).toISOString()}, połączenie z bramką ${czas(p.polaczenie)}${polaczenie}, `
    + `wysłane ${czas(p.wyslane)}, pierwszy bajt ${czas(p.pierwszyBajt)}${kod}, koniec ${czas(p.koniec)}${koniec}; ${gdzie(p)}`,
  );
}

/** Zielony test: samo ostrzeżenie. Zapytania przerwane przez przejście na inną stronę są zwykłe, więc ich tu nie ma. */
export function ostrzezenia(pomiary: PomiarZapytania[]): string[] {
  return pomiary
    .filter((p) => p.stan === 'trwa' || p.koniec! > PROG_MS)
    .map((p) => `Ostrzeżenie: zapytanie do API trwało ${p.koniec === undefined ? `ponad ${PROG_MS}` : p.koniec} ms. ${opiszPomiar(p)}`);
}

const KONTENERY = { bramki: 'supabase_kong_redacta', 'funkcji API': 'supabase_edge_runtime_redacta' };

/** Czerwony test: czasy zapytań i logi bramki oraz funkcji z tego samego czasu. */
export function raportWolnych(pomiary: PomiarZapytania[], czytajLog = logKontenera): string {
  if (!pomiary.length) {
    return `Zapytania do API: serwer deweloperski nie przyjął żadnego, które trwało ponad ${PROG_MS} ms albo nie dostało odpowiedzi.`;
  }
  const okna = oknaZapytan(
    pomiary.map((p) => ({ start: p.przyjecie, czas: p.koniec ?? Math.max(PROG_MS, Date.now() - p.przyjecie), blad: true })),
  );
  const czesci = ['Zapytania do API ponad 2 s albo bez odpowiedzi:', ...pomiary.map(opiszPomiar)];
  for (const [nazwa, kontener] of Object.entries(KONTENERY)) {
    // Parametry adresu bywają tokenem, a bramka zapisuje cały adres.
    const czysty = (w: string) => zaslon(w.replace(/\?[^\s"')]+/g, '?[zasłonięte]'));
    const log = czytajLog(kontener, new Date(okna[0]!.od));
    const wiersze = wybierzWiersze(log, okna).map(czysty);
    // Ostatni wiersz odróżnia milczący kontener od nieudanego odczytu. Skrócenie dopiero po zasłonięciu.
    if (!wiersze.length) wiersze.push(`brak wierszy z tego czasu. ${czysty(log.trim().split('\n').at(-1)!).slice(0, 300)}`);
    czesci.push(`Log ${nazwa} (${kontener}):`, ...wiersze);
  }
  return czesci.join('\n');
}
