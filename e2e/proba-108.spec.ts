/** #108: tymczasowa próba w CI, nie trafia do main. */
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { Agent, request as zapytanieHttp } from 'node:http';
import { expect, test } from '@playwright/test';

const CZAS = 240_000;
const PRZERWY = [0, 50, 150, 400, 800, 1_500, 3_000];
const losowa = <T>(z: T[]) => z[Math.floor(Math.random() * z.length)]!;
const pauza = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const uruchom = (p: string, a: string[]) => {
  const w = spawnSync(p, a, { encoding: 'utf8', timeout: 5_000 });
  return `${w.stdout ?? ''}${w.stderr ?? ''}`.trim();
};
const wKontenerze = (k: string, pole: string) => uruchom('docker', ['inspect', '-f', pole, k]);
const RUNTIME = 'supabase_edge_runtime_redacta';
const KONG = 'supabase_kong_redacta';
const adresIp = () => wKontenerze(RUNTIME, '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}');

/** Osobne, nowe połączenie: czy warstwa odpowiada, gdy tamto zapytanie stoi. */
function sonda(adres: string, agent?: Agent): Promise<string> {
  const start = Date.now();
  return new Promise((ok) => {
    const z = zapytanieHttp(adres, { agent: agent ?? false, timeout: 15_000 }, (o) => {
      o.resume();
      o.on('end', () => ok(`${o.statusCode} po ${Date.now() - start} ms${z.reusedSocket ? ' (ponownie)' : ''}`));
    });
    z.on('timeout', () => z.destroy(new Error('limit 15 s')));
    z.on('error', (b) => ok(`błąd ${b.message} po ${Date.now() - start} ms`));
    z.end();
  });
}

async function stanWTrakcie(ip: string) {
  console.log(`[próba] ${new Date().toISOString()} zapytanie stoi ponad 2 s`);
  for (const k of [KONG, RUNTIME]) {
    const pid = wKontenerze(k, '{{.State.Pid}}');
    console.log(`[próba] gniazda ${k}:\n${uruchom('sudo', ['nsenter', '-t', pid, '-n', 'ss', '-tanoi'])}`);
  }
  console.log(uruchom('docker', ['stats', '--no-stream']));
  const wyniki = await Promise.all([
    sonda('http://127.0.0.1:55621/functions/v1/api/health'), sonda(`http://${ip}:8081/api/health`),
  ]);
  console.log(`[próba] sondy: przez bramkę ${wyniki[0]}, wprost do funkcji ${wyniki[1]}`);
}

function podsumuj(nazwa: string, czasy: number[]) {
  const s = [...czasy].sort((a, b) => a - b);
  const p = (q: number) => s[Math.floor((s.length - 1) * q)];
  console.log(`[próba] ${nazwa}: ${s.length} zapytań, mediana ${p(0.5)} ms, p99 ${p(0.99)} ms, najdłuższe ${s.at(-1)} ms, ponad 2 s: ${s.filter((c) => c > 2_000).length}`);
}

test('próba: pojedyncze zapytania ze strony', async ({ page, request }) => {
  test.skip(process.env.CZESC === '5');
  test.setTimeout(CZAS + 60_000);
  await request.get('/api/health', { timeout: 60_000 });
  const ip = adresIp();
  await page.goto('/');
  const czasy: Record<string, number[]> = {};
  const koniec = Date.now() + CZAS;
  for (let i = 1; Date.now() < koniec; i++) {
    if (i % 15 === 0) await page.goto('/');
    const [metoda, sciezka] = losowa([['GET', '/api/health'], ['GET', '/api/listy?wersja=2'], ['POST', '/api/zapisy']]) as [string, string];
    const tresc = metoda === 'POST'
      ? JSON.stringify({ email: `proba-${randomUUID()}@example.com`, organizacja: null, miejsce: 'firma', prezentacja: false, strona: '/' })
      : undefined;
    const zegar = setTimeout(() => void stanWTrakcie(ip), 2_000);
    const w = await page.evaluate(async ([m, s, t]) => {
      const start = performance.now();
      const o = await fetch(s!, { method: m, body: t, headers: t ? { 'content-type': 'application/json' } : {} }).catch(() => undefined);
      await o?.text();
      return { kod: o?.status ?? 0, czas: Math.round(performance.now() - start) };
    }, [metoda, sciezka, tresc] as const);
    clearTimeout(zegar);
    (czasy[`${metoda} ${sciezka.split('?')[0]} ${w.kod}`] ??= []).push(w.czas);
    await pauza(losowa(PRZERWY));
  }
  for (const [n, c] of Object.entries(czasy)) podsumuj(n, c);
  const razem = Object.values(czasy).flat();
  podsumuj('RAZEM strona', razem);
  await pauza(200);
  expect(Math.max(...razem)).toBeLessThan(2_000);
});

test('próba: bramka i funkcja z pominięciem wyższych warstw', async ({ request }) => {
  test.skip(process.env.CZESC !== '5');
  test.setTimeout(CZAS + 60_000);
  await request.get('/api/health', { timeout: 60_000 });
  const ip = adresIp();
  const tor = async (nazwa: string, adres: string) => {
    const agent = new Agent({ keepAlive: true });
    const czasy: number[] = [];
    const koniec = Date.now() + CZAS;
    while (Date.now() < koniec) {
      const start = Date.now();
      const zegar = setTimeout(() => void stanWTrakcie(ip), 2_000);
      const w = await sonda(adres, agent);
      clearTimeout(zegar);
      czasy.push(Date.now() - start);
      if (Date.now() - start > 2_000) console.log(`[próba] ${nazwa}: ${new Date(start).toISOString()} ${w}`);
      await pauza(losowa(PRZERWY));
    }
    podsumuj(`RAZEM ${nazwa}`, czasy);
    return Math.max(...czasy);
  };
  const najdluzsze = await Promise.all([
    tor('bramka', 'http://127.0.0.1:55621/functions/v1/api/health'), tor('funkcja', `http://${ip}:8081/api/health`),
  ]);
  expect(Math.max(...najdluzsze)).toBeLessThan(2_000);
});
