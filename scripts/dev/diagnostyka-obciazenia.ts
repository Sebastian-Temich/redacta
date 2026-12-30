/**
 * #84: co wypisuje czerwony test obciążenia (e2e/api-obciazenie.spec.ts), żeby z samego logu CI było widać, co wstrzymało
 * API: baza, logowanie, funkcja czy maszyna. Log CI jest publiczny, więc każdy wiersz przechodzi przez `zaslon`.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import os from 'node:os';

export interface Zapytanie {
  start: number;
  /** Czas trwania w ms. */
  czas: number;
  blad?: boolean;
}

export interface Okno {
  od: number;
  do: number;
}

/** Przyczyna bywa zapisana tuż przed zapytaniem albo tuż po nim. */
const ZAPAS = 1_000;

/** Czas najdłuższego zapytania i zapytań z błędem, z zapasem. Nachodzące okna są łączone. */
export function oknaZapytan(zapytania: Zapytanie[]): Okno[] {
  const najdluzsze = Math.max(...zapytania.map((z) => z.czas));
  const wybrane = zapytania.filter((z) => z.blad || z.czas === najdluzsze).sort((a, b) => a.start - b.start);
  const okna: Okno[] = [];
  for (const z of wybrane) {
    const okno = { od: z.start - ZAPAS, do: z.start + z.czas + ZAPAS };
    const ostatnie = okna.at(-1);
    if (ostatnie && okno.od <= ostatnie.do) ostatnie.do = Math.max(ostatnie.do, okno.do);
    else okna.push(okno);
  }
  return okna;
}

/** Wiersze `docker logs --timestamps` z podanych okien. Dwa strumienie, więc kolejność przywraca znacznik czasu. */
export function wybierzWiersze(log: string, okna: Okno[]): string[] {
  return log
    .split('\n')
    .filter((w) => {
      const czas = Date.parse(/^\S+Z(?= +\S)/.exec(w)?.[0] ?? '');
      return okna.some((o) => czas >= o.od && czas <= o.do);
    })
    .sort();
}

const ZASLONA = '[zasłonięte]';

/** Zasłania tokeny, adresy e-mail, klucze i hasła. `znane` to wartości, które test zna i które mogłyby trafić do logu. */
export function zaslon(tekst: string, znane: string[] = []): string {
  let wynik = tekst;
  for (const wartosc of znane) if (wartosc) wynik = wynik.replaceAll(wartosc, ZASLONA);
  return (
    wynik
      // Dane logowania w adresie, np. postgresql://postgres:haslo@db.
      .replace(/:\/\/[^\s/@"']+@/g, `://${ZASLONA}@`)
      .replace(/\beyJ[\w-]+(?:\.[\w-]*)*/g, ZASLONA)
      .replace(/\bsb_(?:secret|publishable)_[\w-]+/g, ZASLONA)
      .replace(/\b(Bearer|Basic)\s+[^\s"',\\]+/gi, `$1 ${ZASLONA}`)
      // Pole w cudzysłowach, także wewnątrz tekstu JSON (\"token\":\"…\").
      .replace(/([\w-]*(?:token|secret|password|apikey|_key|haslo|sekret|otp)\\?"\s*:\s*\\?")(?:[^"\\]|\\[^"])*/gi, `$1${ZASLONA}`)
      .replace(/([\w-]*(?:token|secret|password|apikey|_key|haslo|sekret|otp)\s*[=:]\s*)(?!\[zasłonięte\])[^\s"'&,;\\]+/gi, `$1${ZASLONA}`)
      .replace(/(\$\d+ = )'(?:[^']|'')*'/g, `$1${ZASLONA}`)
      .replace(/[^\s"'<>()[\]=:,;&?/\\]+(?:@|%40)[^\s"'<>()[\]=:,;&?/\\]+/gi, ZASLONA)
      // Długi ciąg liter i cyfr bez nazwy pola. UUID zostaje: to identyfikator zapytania albo obiektu.
      .replace(/(?<![\w+=-])(?=[\w+=-]*\d)(?=[\w+=-]*[a-z])[\w+=-]{32,}/gi, (ciag) =>
        /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(ciag) ? ciag : ZASLONA)
  );
}

/**
 * Początek zapytania z pg_stat_activity, bez literałów i komentarzy. Postgres sam ucina długie zapytania, więc wartość
 * może być niepełna i `zaslon` by jej nie rozpoznał. Dlatego tekst kończy się przed pierwszą z nich.
 */
export function skrotZapytania(zapytanie: string, znane: string[] = []): string {
  const bezWartosci = zapytanie.split(/'|\$(?:[a-z_]\w*)?\$|--|\/\*/i)[0]!;
  return zaslon(bezWartosci.replace(/\s+/g, ' ').trim(), znane).slice(0, 100);
}

/** Liczniki procesora rosną od startu maszyny, więc obciążenie to różnica dwóch odczytów. Pamięć w MB. */
export interface StanMaszyny {
  czas: number;
  praca: number;
  wolne: number;
  /** Tylko Linux: czas, w którym procesor czekał na dysk, i czas zabrany przez hosta maszyny wirtualnej. */
  dysk?: number;
  zabrane?: number;
  pamiec: number;
  pamiecWolna: number;
}

export function stanZProc(stat: string, meminfo: string, czas: number): StanMaszyny {
  const [user, nice, system, wolne, dysk, irq, softirq, zabrane] = (/^cpu +(.+)$/m.exec(stat)?.[1] ?? '').split(/\s+/).map(Number) as [
    number, number, number, number, number, number, number, number,
  ];
  const mb = (pole: string) => Math.round(Number(new RegExp(`^${pole}: +(\\d+)`, 'm').exec(meminfo)?.[1]) / 1024);
  return {
    czas, praca: user + nice + system + irq + softirq, wolne, dysk, zabrane, pamiec: mb('MemTotal'), pamiecWolna: mb('MemAvailable'),
  };
}

function odczytajMaszyne(): StanMaszyny {
  if (process.platform === 'linux') {
    return stanZProc(readFileSync('/proc/stat', 'utf8'), readFileSync('/proc/meminfo', 'utf8'), Date.now());
  }
  const czasy = os.cpus().map((c) => c.times);
  const mb = (bajty: number) => Math.round(bajty / 1024 / 1024);
  return {
    czas: Date.now(),
    praca: czasy.reduce((s, t) => s + t.user + t.nice + t.sys + t.irq, 0),
    wolne: czasy.reduce((s, t) => s + t.idle, 0),
    pamiec: mb(os.totalmem()),
    pamiecWolna: mb(os.freemem()),
  };
}

/** Próbki co pół sekundy: nawet spóźniony odczyt mieści się w sekundzie. Zwrócona funkcja kończy i oddaje próbki. */
export function probkujMaszyne(odczytaj: () => StanMaszyny = odczytajMaszyne): () => StanMaszyny[] {
  const probki = [odczytaj()];
  const zegar = setInterval(() => probki.push(odczytaj()), 500);
  return () => {
    clearInterval(zegar);
    probki.push(odczytaj());
    return probki;
  };
}

/** Wiersz na próbkę: obciążenie od poprzedniej próbki do tej. */
export function opiszProbki(probki: StanMaszyny[]): string[] {
  return probki.slice(1).map((p, i) => {
    const przed = probki[i]!;
    const roznica = (pole: 'praca' | 'wolne' | 'dysk' | 'zabrane') => (p[pole] ?? 0) - (przed[pole] ?? 0);
    const razem = roznica('praca') + roznica('wolne') + roznica('dysk') + roznica('zabrane');
    const procent = (pole: 'praca' | 'dysk' | 'zabrane') => `${Math.round((100 * roznica(pole)) / (razem || 1))}%`;
    const dysk = p.dysk === undefined
      ? 'oczekiwanie na dysk: brak danych'
      : `oczekiwanie na dysk ${procent('dysk')}, zabrane przez hosta ${procent('zabrane')}`;
    return `${new Date(p.czas).toISOString()} procesor ${procent('praca')}, ${dysk}, pamięć zajęta ${p.pamiec - p.pamiecWolna} z ${p.pamiec} MB`;
  });
}

/**
 * Baza nie zapisuje w logu blokad ani długich zapytań, więc co pół sekundy pytamy ją o aktywne sesje. Następne pytanie
 * czeka na odpowiedź na poprzednie. Zwrócona funkcja kończy i oddaje wiersze, także o pytaniu bez odpowiedzi.
 */
export function probkujBaze(sesje: () => Promise<string[]>): () => string[] {
  const wiersze: string[] = [];
  let trwaOd: number | undefined;
  const zapytaj = async () => {
    if (trwaOd !== undefined) return;
    const start = (trwaOd = Date.now());
    const wynik = await sesje().then(
      (s) => `aktywne sesje: ${s.map((w) => w.replace(/\s+/g, ' ')).join(' | ') || 'brak'}`,
      (blad: unknown) => `błąd: ${String(blad).split('\n')[0]}`,
    );
    wiersze.push(`${new Date(start).toISOString()} odpowiedź po ${Date.now() - start} ms, ${wynik}`);
    trwaOd = undefined;
  };
  const zegar = setInterval(() => void zapytaj(), 500);
  return () => {
    clearInterval(zegar);
    const bezOdpowiedzi = trwaOd === undefined ? [] : [`${new Date(trwaOd).toISOString()} bez odpowiedzi od ${Date.now() - trwaOd} ms`];
    return [...wiersze, ...bezOdpowiedzi];
  };
}

const uruchomDocker = (argumenty: string[]): { stdout: string | null; stderr: string | null; error?: Error } =>
  spawnSync('docker', argumenty, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 15_000 });

/** Cały log kontenera od podanej chwili, z dwóch strumieni. */
export function logKontenera(kontener: string, od: Date, uruchom = uruchomDocker): string {
  const { stdout, stderr, error } = uruchom(['logs', '--timestamps', '--since', od.toISOString(), kontener]);
  if (!error) return `${stdout ?? ''}\n${stderr ?? ''}`;
  // Po przekroczeniu czasu albo rozmiaru ostatni wiersz bywa urwany w połowie sekretu, którego `zaslon` nie rozpozna.
  const pelneWiersze = (strumien: string | null) => (strumien ?? '').slice(0, (strumien ?? '').lastIndexOf('\n') + 1);
  return `${pelneWiersze(stdout)}\n${pelneWiersze(stderr)}\n${new Date().toISOString()} docker logs ${kontener}: ${error.message}`;
}

const KONTENERY = { bazy: 'supabase_db_redacta', logowania: 'supabase_auth_redacta', 'funkcji API': 'supabase_edge_runtime_redacta' };

/** Całość dla czerwonego wyniku. Bez zapytań (błąd przed serią) pokazuje logi od początku testu. */
export function raportObciazenia(
  { zapytania, probki, baza, od, tajne }: { zapytania: Zapytanie[]; probki: StanMaszyny[]; baza: string[]; od: Date; tajne: string[] },
  czytajLog = logKontenera,
): string {
  const okna = zapytania.length ? oknaZapytan(zapytania) : [{ od: od.getTime(), do: Date.now() }];
  const zakres = okna.map((o) => `${new Date(o.od).toISOString()} – ${new Date(o.do).toISOString()}`).join(', ');
  const czesci = [`Diagnostyka testu obciążenia, logi z czasu: ${zakres}`];
  for (const [nazwa, kontener] of Object.entries(KONTENERY)) {
    const log = czytajLog(kontener, new Date(okna[0]!.od));
    const wiersze = wybierzWiersze(log, okna);
    // Ostatni wiersz pokazuje, czy kontener milczał, czy nie dało się odczytać jego logu.
    // Najpierw zasłonięcie, potem skrócenie: po ucięciu początku sekretu nie da się już rozpoznać.
    if (!wiersze.length) wiersze.push(`brak wierszy z tego czasu. ${zaslon(log.trim().split('\n').at(-1)!, tajne).slice(0, 300)}`);
    czesci.push(`Log ${nazwa} (${kontener}):`, ...wiersze.map((w) => zaslon(w, tajne)));
  }
  czesci.push('Sesje bazy (pg_stat_activity):', ...wybierzWiersze(baza.join('\n'), okna).map((w) => zaslon(w, tajne)));
  czesci.push('Obciążenie maszyny w całej serii:', ...opiszProbki(probki));
  return czesci.join('\n');
}
