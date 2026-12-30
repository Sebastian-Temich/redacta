/**
 * #68: lokalne API pod obciążeniem. Przy policy = "per_worker" Edge Runtime wymienia proces funkcji, gdy ten zużyje
 * sekundę procesora, a ta seria dochodzi do granicy wiele razy. Żadne zapytanie nie może wtedy zawisnąć, przepaść ani
 * zapisać się podwójnie.
 *
 * #84: czerwony wynik wypisuje logi usług z czasu najdłuższego zapytania i obciążenie maszyny w całej serii.
 */
import { execFileSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext } from '@playwright/test';
import postgres from 'postgres';
import {
  logKontenera, probkujBaze, probkujMaszyne, raportObciazenia, zaslon, type Zapytanie,
} from '../scripts/dev/diagnostyka-obciazenia.ts';

test.skip(Boolean(process.env.BASE_URL), 'wymaga lokalnego Supabase');

const HASLO = 'przykladowe-haslo-1';
/** Kryterium z #68: tyle najwyżej czeka każde zapytanie. */
const LIMIT = 5_000;
const KOLEJNE = 40;
/** Tyle połączeń naraz otwiera przeglądarka do jednego adresu. */
const TORY = 6;
const ROWNOLEGLE = 15;
/** Zwykłe zapytanie zużywa około 2 ms procesora. Duża treść, odrzucana z kodem 422, szybko dochodzi do sekundy. */
const DUZA_TRESC = { nazwa: 'x'.repeat(1_001), wersja: 1, dane: Array.from({ length: 1_000_000 }, () => []) };

const polacz = () => postgres({
  host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres', max: 1,
  onnotice: () => {},
});
const sql = polacz();
/** Osobne połączenie: podgląd sesji nie może czekać na zapytania testu. */
const podglad = polacz();
test.afterAll(() => Promise.all([sql.end(), podglad.end({ timeout: 5 })]));

/** Kto w bazie pracuje albo czeka, na co i jak długo. */
async function sesjeBazy(): Promise<string[]> {
  const wiersze = await podglad<{ opis: string }[]>`
    select concat_ws(' ', usename, state, coalesce(wait_event_type || '/' || wait_event, 'bez czekania'),
      round(extract(epoch from clock_timestamp() - query_start) * 1000) || ' ms:', left(query, 100)) as opis
    from pg_stat_activity
    where backend_type = 'client backend' and state <> 'idle' and pid <> pg_backend_pid()
    order by query_start`;
  return wiersze.map((w) => w.opis);
}

let zapytania: Zapytanie[] = [];
/** Wartości, których nie może być w publicznym logu CI. */
let tajne: string[] = [];
let poczatekTestu: Date;
let zakonczProbki: ReturnType<typeof probkujMaszyne>;
let zakonczPodglad: ReturnType<typeof probkujBaze>;

test.beforeEach(() => {
  zapytania = [];
  tajne = [HASLO];
  poczatekTestu = new Date();
  zakonczProbki = probkujMaszyne();
  zakonczPodglad = probkujBaze(sesjeBazy);
});

// Hook, a nie koniec testu: działa po każdej nieudanej asercji i po przekroczeniu czasu testu.
test.afterEach(() => {
  const probki = zakonczProbki();
  const baza = zakonczPodglad();
  const { status, expectedStatus } = test.info();
  if (status !== expectedStatus) console.log(raportObciazenia({ zapytania, probki, baza, od: poczatekTestu, tajne }));
});

function kluczSystemowy(): string {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) return process.env.SUPABASE_SERVICE_ROLE_KEY;
  const stan = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const klucz = /^SERVICE_ROLE_KEY="?([^"\n]+)"?$/m.exec(stan)?.[1];
  if (!klucz) throw new Error('supabase status nie podaje SERVICE_ROLE_KEY');
  return klucz;
}

/** Kod TOTP (RFC 6238, SHA-1, 30 s, 6 cyfr) z klucza w base32. */
function kodTotp(sekret: string): string {
  const bity = [...sekret.replace(/=+$/, '')]
    .map((z) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(z).toString(2).padStart(5, '0'))
    .join('');
  const klucz = Buffer.from((bity.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const licznik = Buffer.alloc(8);
  licznik.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const skrot = createHmac('sha1', klucz).update(licznik).digest();
  const przesuniecie = skrot.at(-1)! & 15;
  return String((skrot.readUInt32BE(przesuniecie) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Ekspert ISKT po drugim składniku: jego zapis regulacji podnosi numer wersji, więc powtórzony zapis widać. */
async function zalogujEksperta(request: APIRequestContext) {
  const klucz = kluczSystemowy();
  const email = `e2e-obciazenie-${randomUUID().slice(0, 8)}@iskt.example`;
  tajne.push(klucz, email);
  const konto = await request.post('http://127.0.0.1:55621/auth/v1/admin/users', {
    headers: { apikey: klucz, authorization: `Bearer ${klucz}` },
    data: { email, password: HASLO, email_confirm: true },
  });
  expect(konto.status()).toBe(200);
  const { id } = (await konto.json()) as { id: string };
  await sql`insert into redacta.konta (user_id, imie_nazwisko) values (${id}, 'Ewa Ekspercka')`;
  await sql`insert into redacta.role_iskt (user_id, rola) values (${id}, 'ekspert')`;

  const wyslij = async (sciezka: string, data: object, token?: string) => {
    const o = await request.post(sciezka, { data, headers: token ? { authorization: `Bearer ${token}` } : {} });
    expect(o.status(), sciezka).toBe(200);
    const odpowiedz = (await o.json()) as { token: string; id: string; sekret: string };
    tajne.push(odpowiedz.token, odpowiedz.sekret);
    return odpowiedz;
  };
  const { token } = await wyslij('/api/sesja/zaloguj', { email, haslo: HASLO });
  const totp = await wyslij('/api/sesja/totp/rozpocznij', {}, token);
  return (await wyslij('/api/sesja/totp/potwierdz', { id: totp.id, kod: kodTotp(totp.sekret) }, token)).token;
}

test('#68: seria kolejnych i równoległych zapytań: każde ma odpowiedź w 5 s, a każdy zapis jest jeden', async ({ request }) => {
  test.setTimeout(180_000);
  expect((await request.get('/api/health', { timeout: 60_000 })).status()).toBe(200);
  const authorization = `Bearer ${await zalogujEksperta(request)}`;
  const poczatek = new Date();
  const bledy: string[] = [];

  const zapytaj = async (metoda: 'GET' | 'POST' | 'PUT', sciezka: string, oczekiwany: number, data?: object) => {
    const start = Date.now();
    let blad: string | undefined;
    try {
      const o = await request.fetch(sciezka, { method: metoda, headers: { authorization }, data, timeout: LIMIT });
      const tresc = await o.text();
      if (o.status() !== oczekiwany) blad = `${o.status()} ${tresc}`;
    } catch (wyjatek) {
      blad = String(wyjatek).split('\n')[0];
    }
    if (blad) bledy.push(zaslon(`${new Date(start).toISOString()} ${metoda} ${sciezka}: ${blad}`, tajne));
    zapytania.push({ start, czas: Date.now() - start, blad: Boolean(blad) });
  };

  const znak = randomUUID().slice(0, 8);
  // Numer zmienia się przy każdym zapisie, bo dziennik pomija zapisy bez zmian.
  const pola = (nazwa: string, wersja: number) => ({ nazwa, numer: `Dz.U. 2026 poz. ${wersja}`, zrodlo: 'https://prawo.example/1' });
  const nazwy = ['Kolejna', ...Array.from({ length: TORY }, (_, i) => `Równoległa ${i + 1}`)];
  for (const nazwa of nazwy) {
    await zapytaj('POST', '/api/redakcja/regulacje', 201, { ...pola(`${nazwa} ${znak}`, 0), operacja: randomUUID() });
  }
  const regulacje = await sql<{ id: string; nazwa: string }[]>`
    select id, nazwa from redacta.regulacje where nazwa like ${`% ${znak}`} order by nazwa`;
  expect(regulacje, bledy.join('\n')).toHaveLength(nazwy.length);

  /** Zapis z numerem wersji i odczyt, na zmianę. Wykonany drugi raz zapis dostałby 409. */
  const zapisyIOdczyty = async (r: { id: string; nazwa: string }, rundy: number, duzaTresc: boolean) => {
    // Po kilku błędach wynik jest znany, a dalsze czekanie zabrałoby tylko czas zestawu.
    for (let wersja = 1; wersja <= rundy && bledy.length < 5; wersja++) {
      await zapytaj('PUT', `/api/redakcja/regulacje/${r.id}`, 200, { ...pola(r.nazwa, wersja), wersja });
      if (duzaTresc) await zapytaj('PUT', `/api/redakcja/regulacje/${r.id}`, 422, DUZA_TRESC);
      await zapytaj('GET', wersja % 2 ? '/api/sesja' : '/api/redakcja/listy', 200);
    }
  };
  const kolejna = regulacje.find((r) => r.nazwa.startsWith('Kolejna'))!;
  await zapisyIOdczyty(kolejna, KOLEJNE, true);
  // TYMCZASOWE, do cofnięcia przed review: wstrzymuje bazę na 6 s, żeby zobaczyć w CI czerwony wynik.
  const wstrzymajBaze = async () => {
    const czekaj = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
    await czekaj(3_000);
    console.log(`PRÓBA: baza wstrzymana od ${new Date().toISOString()}`);
    if (test.info().project.name === 'chromium') {
      execFileSync('docker', ['pause', 'supabase_db_redacta']);
      await czekaj(6_000);
      execFileSync('docker', ['unpause', 'supabase_db_redacta']);
    } else {
      await sql.begin(async (t) => {
        await t`lock table redacta.regulacje in access exclusive mode`;
        await czekaj(6_000);
      });
    }
    console.log(`PRÓBA: baza zwolniona o ${new Date().toISOString()}`);
  };
  await Promise.all([
    wstrzymajBaze(),
    ...regulacje.filter((r) => r !== kolejna).map((r) => zapisyIOdczyty(r, ROWNOLEGLE, false)),
  ]);

  const czasy = zapytania.map((z) => z.czas);
  const log = logKontenera('supabase_edge_runtime_redacta', poczatek);
  const wymiany = log.match(/CPU time soft limit reached/g)?.length ?? 0;
  const opis = `${czasy.length} zapytań, najdłuższe ${Math.max(...czasy)} ms, limit procesora osiągnięty ${wymiany} razy`;
  test.info().annotations.push({ type: 'obciążenie', description: opis });
  console.log(`API pod obciążeniem: ${opis}`);
  if (bledy.length) console.log(`Zapytania bez dobrej odpowiedzi:\n${bledy.join('\n')}`);

  expect(czasy.length).toBeGreaterThanOrEqual(300);
  expect(bledy).toEqual([]);
  expect(Math.max(...czasy)).toBeLessThan(LIMIT);
  // Bez toContain: przy błędzie wypisałby cały log bez zasłaniania.
  expect(log.includes('serving the request'), 'log funkcji API jest odczytany').toBe(true);
  expect(wymiany, 'żaden proces nie jest wymieniany w trakcie obsługi').toBe(0);

  const zapisane = await sql<{ id: string; wersja: number; wpisy: number }[]>`
    select r.id, r.wersja, (select count(*)::int from redacta.dziennik d where d.obiekt_id = r.id) as wpisy
    from redacta.regulacje r where r.id in ${sql(regulacje.map((r) => r.id))}`;
  for (const { id, wersja, wpisy } of zapisane) {
    const zapisow = (id === kolejna.id ? KOLEJNE : ROWNOLEGLE) + 1;
    expect({ wersja, wpisy }, 'każdy zapis wykonany raz').toEqual({ wersja: zapisow, wpisy: zapisow });
  }
});
