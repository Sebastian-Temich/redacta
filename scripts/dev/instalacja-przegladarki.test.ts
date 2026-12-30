import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIMITY, najdluzszyCzasMs, zainstaluj, type Limity } from './instalacja-przegladarki.ts';
import { REPO } from './ustawienia.ts';

const SKRYPT = path.join(REPO, 'scripts/dev/instalacja-przegladarki.ts');
const KROTKIE: Limity = { proby: 3, probaMs: 700, naprawaMs: 300, lagodnieMs: 200, zabijanieMs: 3000 };

let katalog: string;
let pidy: string;

beforeEach(() => {
  katalog = mkdtempSync(path.join(tmpdir(), 'instalacja-'));
  pidy = path.join(katalog, 'pidy');
  writeFileSync(pidy, '');
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const pid of zapisanePidy()) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // Proces już nie działa.
    }
  }
  rmSync(katalog, { recursive: true, force: true });
});

const zapisanePidy = () => readFileSync(pidy, 'utf8').split('\n').filter(Boolean).map(Number);

function dziala(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (blad) {
    // EPERM: proces roota nadal działa.
    return (blad as NodeJS.ErrnoException).code !== 'ESRCH';
  }
}

/** Pętla, która zapisuje swój pid i nie reaguje na SIGTERM. */
const petla = () => `trap "" TERM; echo $$ >> "${pidy}"; while :; do sleep 1; done`;

/** Zawieszona instalacja: proces główny i potomek, oba głuche na SIGTERM. */
const zawieszona = (potomek = `sh -c '${petla()}'`) => ['sh', '-c', `trap "" TERM; ${potomek} & ${petla()}`];

/** Pierwsza próba się zawiesza, następna kończy się powodzeniem. */
const zawieszonaRaz = (potomek?: string) => {
  const [sh, c, tresc] = zawieszona(potomek) as [string, string, string];
  return [sh, c, `if [ -s "${pidy}" ]; then exit 0; fi; ${tresc}`];
};

async function wszystkieZabite(ile: number) {
  const lista = zapisanePidy();
  expect(lista).toHaveLength(ile);
  await vi.waitFor(() => expect(lista.filter(dziala)).toEqual([]), 2000);
}

describe('#79: instalacja przeglądarki w CI', () => {
  it('próba głucha na SIGTERM jest zabita razem z potomkami, a następna się udaje', async () => {
    expect(await zainstaluj(zawieszonaRaz(), KROTKIE)).toEqual({ udana: true, proby: 2 });
    await wszystkieZabite(2);
  }, 15_000);

  it('trzy zawieszone próby kończą się niepowodzeniem w wyliczonym czasie', async () => {
    const start = Date.now();
    expect(await zainstaluj(zawieszona(), KROTKIE)).toEqual({ udana: false, proby: 3 });
    expect(Date.now() - start).toBeLessThan(najdluzszyCzasMs(KROTKIE));
    await wszystkieZabite(6);
  }, 20_000);

  it('najdłuższy czas trzech prób z limitami CI jest krótszy niż 10 minut', () => {
    expect(LIMITY.proby).toBe(3);
    expect(najdluzszyCzasMs(LIMITY)).toBeLessThan(10 * 60_000);
  });

  it('przed ponowną próbą, a nie przed pierwszą, działa naprawa, i nie zatrzymuje ponowień', async () => {
    const slad = path.join(katalog, 'slad');
    const naprawa = ['sh', '-c', `echo naprawa >> "${slad}"; exit 1`];
    const nieudana = ['sh', '-c', `echo proba >> "${slad}"; exit 1`];
    expect(await zainstaluj(nieudana, KROTKIE, naprawa)).toEqual({ udana: false, proby: 3 });
    expect(readFileSync(slad, 'utf8').trim().split('\n')).toEqual(['proba', 'naprawa', 'proba', 'naprawa', 'proba']);
  }, 15_000);

  // Poza Linuksem skrypt zna tylko grupę procesów; tu potomek ma własną sesję, jak polecenie uruchomione przez sudo.
  it.runIf(process.platform === 'linux')('zabija też potomka we własnej sesji', async () => {
    expect(await zainstaluj(zawieszonaRaz(`setsid sh -c '${petla()}'`), KROTKIE)).toEqual({ udana: true, proby: 2 });
    await wszystkieZabite(2);
  }, 15_000);

  // Przyczyna zawieszeń: apt działa jako root, a zwykły użytkownik nie może wysłać mu sygnału. Sudo bez hasła ma runner GitHuba.
  it.runIf(process.platform === 'linux' && process.env.GITHUB_ACTIONS === 'true')(
    'zabija też potomka uruchomionego przez sudo',
    async () => {
      expect(await zainstaluj(zawieszonaRaz(`sudo -n sh -c '${petla()}'`), KROTKIE)).toEqual({ udana: true, proby: 2 });
      await wszystkieZabite(2);
    },
    15_000,
  );

  describe('polecenie z kroku CI', () => {
    const atrapa = (nazwa: string, tresc: string) => {
      const plik = path.join(katalog, nazwa);
      writeFileSync(plik, `#!/bin/sh\n${tresc}\n`);
      chmodSync(plik, 0o755);
    };
    const argumenty = [SKRYPT, 'install-deps', 'webkit'];
    const srodowisko = () => ({ ...process.env, PATH: `${katalog}:${process.env.PATH}`, GITHUB_RUN_ID: '123' });
    const uruchom = () => spawnSync(process.execPath, argumenty, { encoding: 'utf8', env: srodowisko() });

    it('po anulowaniu kroku zabija instalację i nie zaczyna kolejnej próby', async () => {
      atrapa('pnpm', petla());
      atrapa('sudo', 'exit 0');
      const proces = spawn(process.execPath, argumenty, { stdio: 'ignore', env: srodowisko() });
      const koniec = new Promise((ok) => proces.once('exit', ok));
      await vi.waitFor(() => expect(zapisanePidy()).toHaveLength(1), 5000);
      proces.kill('SIGINT');
      expect(await koniec).toBe(1);
      await wszystkieZabite(1);
    }, 15_000);

    it('po trzech nieudanych próbach kończy się błędem z podpowiedzią gh run rerun', () => {
      const wywolania = path.join(katalog, 'wywolania');
      atrapa('pnpm', `echo "$@" >> "${wywolania}"; exit 7`);
      atrapa('sudo', 'exit 0');
      const wynik = uruchom();
      expect(wynik.status).toBe(1);
      expect(readFileSync(wywolania, 'utf8')).toBe('exec playwright install-deps webkit\n'.repeat(3));
      expect(wynik.stdout).toMatch(
        /^::error title=Instalacja przeglądarek Playwright::.*To nie jest błąd kodu PR: ponów job poleceniem gh run rerun 123 --failed\.$/m,
      );
    }, 15_000);

    it('po udanej próbie kończy się kodem 0 i pokazuje wyjście instalacji', () => {
      atrapa('pnpm', 'echo zainstalowano');
      const wynik = uruchom();
      expect(wynik.status).toBe(0);
      expect(wynik.stdout).toContain('zainstalowano');
      expect(wynik.stdout).not.toContain('::error');
    }, 15_000);
  });

  it('krok i job e2e mają własny timeout-minutes, a krok używa tego skryptu', () => {
    const ci = readFileSync(path.join(REPO, '.github/workflows/ci.yml'), 'utf8');
    const job = /\n {2}e2e:\n([\s\S]*?)\n {2}[\w-]+:\n/.exec(ci)?.[1] ?? '';
    const minuty = (tekst: string, wciecie: number) =>
      Number(new RegExp(`^ {${wciecie}}timeout-minutes: (\\d+)$`, 'm').exec(tekst)?.[1]);
    const krok = job.split(/\n {6}- /).find((k) => k.startsWith('name: Przeglądarka Playwright\n')) ?? '';

    expect(krok).toContain(`node ${path.relative(REPO, SKRYPT)} `);
    // Skrypt kończy się pierwszy, z podpowiedzią; limit kroku jest drugim zabezpieczeniem, a limit joba trzecim.
    expect(minuty(krok, 8) * 60_000).toBeGreaterThan(najdluzszyCzasMs(LIMITY));
    expect(minuty(job, 4)).toBeGreaterThan(minuty(krok, 8));
  });
});
