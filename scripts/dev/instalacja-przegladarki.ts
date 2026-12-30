/**
 * Instalacja przeglądarki Playwright w CI: 3 próby, każda z twardym limitem czasu.
 *
 *   node scripts/dev/instalacja-przegladarki.ts install-deps webkit
 *   node scripts/dev/instalacja-przegladarki.ts install --with-deps webkit
 *
 * `timeout` tu nie wystarcza: playwright uruchamia apt przez sudo, a zwykły użytkownik nie może wysłać sygnału
 * procesowi roota. Apt działał więc dalej i trzymał wyjście kroku (#79). Skrypt zabija całe drzewo procesów.
 */
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { setTimeout as czekaj } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

export interface Limity {
  proby: number;
  probaMs: number;
  naprawaMs: number;
  /** Czas na zakończenie po SIGTERM. */
  lagodnieMs: number;
  /** Czas na zabijanie przez SIGKILL. */
  zabijanieMs: number;
}

/** Zwykła instalacja trwa 15–51 s (T-79.md). Razem poniżej 10 minut: `najdluzszyCzasMs`. */
export const LIMITY: Limity = { proby: 3, probaMs: 165_000, naprawaMs: 15_000, lagodnieMs: 3000, zabijanieMs: 5000 };

export function najdluzszyCzasMs(l: Limity): number {
  const zatrzymanie = l.lagodnieMs + l.zabijanieMs;
  return l.proby * (l.probaMs + zatrzymanie) + (l.proby - 1) * (l.naprawaMs + zatrzymanie);
}

/** Uzupełnia `znane` o potomków, także tych we własnej grupie albo sesji, i zwraca działające procesy. */
function dzialajaceZDrzewa(znane: Set<number>): number[] {
  const procesy = readdirSync('/proc')
    .filter((nazwa) => /^\d+$/.test(nazwa))
    .flatMap((nazwa) => {
      try {
        const stat = readFileSync(`/proc/${nazwa}/stat`, 'utf8');
        // Nazwa procesu w nawiasie może mieć spacje, więc pola liczymy od ostatniego nawiasu.
        const [stan, ...pola] = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
        return stan === 'Z' ? [] : [{ pid: Number(nazwa), nadrzedne: pola.slice(0, 3).map(Number) }];
      } catch {
        return []; // Proces zakończył się w trakcie odczytu.
      }
    });
  let przed: number;
  do {
    przed = znane.size;
    for (const p of procesy) if (p.nadrzedne.some((pid) => znane.has(pid))) znane.add(p.pid);
  } while (znane.size > przed);
  return procesy.map((p) => p.pid).filter((pid) => znane.has(pid));
}

/** Wysyła sygnał i zwraca liczbę celów, które jeszcze działały. Poza Linuksem (testy na Macu) celem jest grupa. */
function wyslij(korzen: number, znane: Set<number>, sygnal: 'SIGTERM' | 'SIGKILL'): number {
  const cele = process.platform === 'linux' ? dzialajaceZDrzewa(znane) : [-korzen];
  const roota: number[] = [];
  let dzialalo = 0;
  for (const pid of cele) {
    try {
      process.kill(pid, sygnal);
      dzialalo += 1;
    } catch (blad) {
      if (process.platform === 'linux' && (blad as NodeJS.ErrnoException).code === 'EPERM') roota.push(pid);
    }
  }
  if (roota.length > 0) {
    spawnSync('sudo', ['-n', 'kill', '-s', sygnal.slice(3), '--', ...roota.map(String)], { stdio: 'ignore', timeout: 2000 });
  }
  return dzialalo + roota.length;
}

async function zatrzymaj(korzen: number, l: Pick<Limity, 'lagodnieMs' | 'zabijanieMs'>): Promise<void> {
  const znane = new Set([korzen]);
  for (const [sygnal, czas] of [['SIGTERM', l.lagodnieMs], ['SIGKILL', l.zabijanieMs]] as const) {
    const koniec = Date.now() + czas;
    while (Date.now() < koniec) {
      if (wyslij(korzen, znane, sygnal) === 0) return;
      await czekaj(Math.min(100, czas));
    }
  }
  console.log('Część procesów instalacji nadal działa mimo SIGKILL.');
}

let aktywny: number | undefined;
let przerwane = false;

/** Zwraca kod wyjścia albo „limit”. */
async function uruchom(polecenie: string[], limitMs: number, l: Limity): Promise<number | 'limit'> {
  const [program = '', ...argumenty] = polecenie;
  // Własna grupa procesów oraz wyjście przez potok: ocalały proces nie trzyma wtedy wyjścia kroku CI.
  const proces = spawn(program, argumenty, { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  proces.stdout.on('data', (dane: Buffer) => process.stdout.write(dane));
  proces.stderr.on('data', (dane: Buffer) => process.stderr.write(dane));
  const zamkniete = new Promise<void>((ok) => proces.once('close', () => ok()));
  const kod = new Promise<number>((ok) => {
    proces.once('error', (blad) => {
      console.log(blad.message);
      ok(127);
    });
    proces.once('exit', (k) => ok(k ?? 1));
  });
  aktywny = proces.pid;
  const budzik = new AbortController();
  const wynik = await Promise.race([kod, czekaj(limitMs, 'limit' as const, { signal: budzik.signal })]);
  budzik.abort();
  if (wynik !== 0 && proces.pid !== undefined) await zatrzymaj(proces.pid, l);
  aktywny = undefined;
  // Końcówka wyjścia; proces w tle mógłby trzymać potok bez końca.
  await Promise.race([zamkniete, czekaj(500)]);
  proces.stdout.destroy();
  proces.stderr.destroy();
  proces.unref();
  return wynik;
}

export async function zainstaluj(
  polecenie: string[],
  l: Limity = LIMITY,
  naprawa?: string[],
): Promise<{ udana: boolean; proby: number }> {
  for (let nr = 1; nr <= l.proby; nr += 1) {
    if (nr > 1 && naprawa && !przerwane) await uruchom(naprawa, l.naprawaMs, l);
    if (przerwane) return { udana: false, proby: nr - 1 };
    console.log(`Próba ${nr} z ${l.proby}, limit ${l.probaMs / 1000} s: ${polecenie.join(' ')}`);
    const wynik = await uruchom(polecenie, l.probaMs, l);
    if (wynik === 0) return { udana: true, proby: nr };
    console.log(`Próba ${nr} nieudana (${wynik === 'limit' ? 'przekroczony limit czasu' : `kod ${wynik}`}).`);
  }
  return { udana: false, proby: l.proby };
}

async function start(argumenty: string[]) {
  // Limit kroku albo anulowanie przebiegu: instalacja ma własną grupę, więc sama nie dostanie sygnału.
  for (const sygnal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(sygnal, () => {
      przerwane = true;
      const koniec = () => process.exit(1);
      if (aktywny === undefined) koniec();
      else void zatrzymaj(aktywny, { lagodnieMs: 0, zabijanieMs: LIMITY.zabijanieMs }).then(koniec);
    });
  }
  // Zabity apt może zostawić niedokończoną konfigurację pakietów, a wtedy następna próba padłaby od razu.
  const naprawa = process.platform === 'linux' ? ['sudo', '-n', 'dpkg', '--configure', '-a'] : undefined;
  const { udana, proby } = await zainstaluj(['pnpm', 'exec', 'playwright', ...argumenty], LIMITY, naprawa);
  if (!udana) {
    console.log(
      `::error title=Instalacja przeglądarek Playwright::playwright ${argumenty[0]} nie udał się w ${proby} próbach po najwyżej ${LIMITY.probaMs / 1000} s (sieć, CDN, apt). To nie jest błąd kodu PR: ponów job poleceniem gh run rerun ${process.env.GITHUB_RUN_ID ?? 'RUN'} --failed.`,
    );
  }
  process.exitCode = udana ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await start(process.argv.slice(2));
