import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { request } from 'node:https';
import { connect, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { zapewnijCertyfikat, type Certyfikat } from './certyfikat.ts';
import type { PomiarZapytania } from './pomiar-api.ts';
import { adresNasluchu, utworzSerwer } from './serwer.ts';

let katalog: string;
let certyfikat: Certyfikat;
let api: Server;
let serwer: ReturnType<typeof utworzSerwer>;
let port: number;
const zadaniaApi: { url: string; naglowki: IncomingMessage['headers']; tresc: string }[] = [];

function polacz(cel: number): Promise<void> {
  return new Promise((ok, blad) => {
    const g = connect(cel, '127.0.0.1', () => {
      g.destroy();
      ok();
    });
    g.on('error', blad);
  });
}

async function nasluchuj(s: { listen: Server['listen']; address: Server['address'] }) {
  const nowy = await new Promise<number>((ok) => {
    s.listen(0, '127.0.0.1', () => ok((s.address() as AddressInfo).port));
  });
  // Sandbox na macOS odrzuca czasem pierwsze połączenie ze świeżym portem (EPERM), zanim dotrze do serwera.
  for (let proba = 1; ; proba++) {
    try {
      await polacz(nowy);
      return nowy;
    } catch (blad) {
      if ((blad as NodeJS.ErrnoException).code !== 'EPERM' || proba === 20) throw blad;
      await new Promise((ok) => setTimeout(ok, 50));
    }
  }
}

interface Odpowiedz {
  kod: number;
  naglowki: IncomingMessage['headers'];
  tresc: string;
}

/** Surowa ścieżka, bez normalizacji, którą robi fetch. */
function pobierz(
  sciezka: string,
  opcje: { host?: string; metoda?: string; tresc?: string; naglowki?: Record<string, string> } = {},
): Promise<Odpowiedz> {
  return new Promise((ok, blad) => {
    const z = request(
      {
        host: '127.0.0.1',
        port,
        path: sciezka,
        method: opcje.metoda ?? 'GET',
        servername: 'localhost',
        ca: certyfikat.ca,
        headers: { host: opcje.host ?? `localhost:${port}`, ...opcje.naglowki },
      },
      (o) => {
        let tresc = '';
        o.setEncoding('utf8');
        o.on('data', (c) => (tresc += c));
        o.on('end', () => ok({ kod: o.statusCode ?? 0, naglowki: o.headers, tresc }));
      },
    );
    z.on('error', blad);
    z.end(opcje.tresc);
  });
}

beforeAll(async () => {
  katalog = await mkdtemp(path.join(tmpdir(), 'redacta-serwer-'));
  certyfikat = await zapewnijCertyfikat({ katalog: path.join(katalog, 'cert'), nazwa: 'imac.local' });

  for (const [app, plik, tresc] of [
    ['www', 'index.html', 'STRONA WWW'],
    ['www', 'logowanie.html', 'STRONA LOGOWANIE'],
    ['www', '404.html', 'STRONA 404'],
    ['iskt', 'index.html', 'STRONA ISKT'],
    ['iskt', 'assets/a.js', 'SKRYPT'],
    ['panel', 'index.html', 'STRONA PANEL'],
  ] as const) {
    const cel = path.join(katalog, app, plik);
    await mkdir(path.dirname(cel), { recursive: true });
    await writeFile(cel, tresc);
  }
  await writeFile(path.join(katalog, 'tajne.txt'), 'POZA DIST');

  api = createServer((z, o) => {
    let tresc = '';
    z.on('data', (c) => (tresc += c));
    z.on('end', () => {
      zadaniaApi.push({ url: z.url ?? '', naglowki: z.headers, tresc });
      o.writeHead(200, { 'content-type': 'application/json' }).end('{"status":"ok"}');
    });
  });
  const portApi = await nasluchuj(api);

  serwer = utworzSerwer({
    certyfikat,
    nazwy: ['localhost', '127.0.0.1', 'imac.local'],
    adresApi: `http://127.0.0.1:${portApi}`,
    aplikacje: [
      { prefiks: '/panel/', zrodlo: { katalog: path.join(katalog, 'panel'), spa: true } },
      { prefiks: '/iskt/', zrodlo: { katalog: path.join(katalog, 'iskt'), spa: true } },
      { prefiks: '/', zrodlo: { katalog: path.join(katalog, 'www'), spa: false } },
    ],
  });
  port = await nasluchuj(serwer);
});

afterAll(async () => {
  serwer?.close();
  api?.close();
  await rm(katalog, { recursive: true, force: true });
});

describe('adres nasłuchu', () => {
  it('bez trybu sieci serwer słucha tylko na 127.0.0.1', () => {
    expect(adresNasluchu(false)).toBe('127.0.0.1');
    expect(serwer.address()).toMatchObject({ address: '127.0.0.1' });
  });

  it('tryb sieci słucha na wszystkich interfejsach', () => {
    expect(adresNasluchu(true)).toBe('0.0.0.0');
  });
});

describe('aplikacje pod jednym adresem', () => {
  it.each([
    ['/', 'STRONA WWW'],
    ['/logowanie', 'STRONA LOGOWANIE'],
    ['/iskt/', 'STRONA ISKT'],
    ['/iskt/klienci/7', 'STRONA ISKT'],
    ['/iskt/listy/umowa_powierzenia/wersje/1.0', 'STRONA ISKT'],
    ['/iskt/listy/umowa_powierzenia/wersje/12.10?a=1', 'STRONA ISKT'],
    ['/iskt/assets/a.js', 'SKRYPT'],
    ['/panel/','STRONA PANEL'],
    ['/panel/?et=1', 'STRONA PANEL'],
  ])('%s podaje właściwą aplikację', async (sciezka, tresc) => {
    const o = await pobierz(sciezka);
    expect(o.kod).toBe(200);
    expect(o.tresc).toBe(tresc);
  });

  it('adres aplikacji bez ukośnika przekierowuje na adres z ukośnikiem', async () => {
    const o = await pobierz('/panel');
    expect(o.kod).toBe(308);
    expect(o.naglowki.location).toBe('/panel/');
  });

  it('nieznana strona serwisu to 404, a brakujący plik aplikacji nie dostaje index.html', async () => {
    expect(await pobierz('/nie-ma')).toMatchObject({ kod: 404, tresc: 'STRONA 404' });
    for (const plik of ['brak.js', 'brak.css', 'brak-1.0.js', 'brak.woff2']) {
      expect(await pobierz(`/iskt/assets/${plik}`), plik).toMatchObject({ kod: 404, tresc: '{"kod":"nie_znaleziono"}' });
    }
  });

  it.each(['/../tajne.txt', '/%2e%2e/tajne.txt', '/..%2ftajne.txt', '/iskt/..%2f..%2ftajne.txt', '/%00', '/%zz'])(
    'nie podaje plików spoza zbudowanej aplikacji: %s',
    async (sciezka) => {
      const o = await pobierz(sciezka);
      expect(o.kod).toBeGreaterThanOrEqual(400);
      expect(o.tresc).not.toContain('POZA DIST');
    },
  );
});

describe('przekazywanie do Supabase', () => {
  it('/api/ trafia do funkcji api z metodą, zapytaniem i treścią', async () => {
    zadaniaApi.length = 0;
    const o = await pobierz('/api/health?a=1', {
      metoda: 'POST',
      tresc: 'dane',
      naglowki: { 'x-forwarded-for': '10.0.0.9' },
    });
    expect(o).toMatchObject({ kod: 200, tresc: '{"status":"ok"}' });
    expect(zadaniaApi).toHaveLength(1);
    expect(zadaniaApi[0]).toMatchObject({ url: '/functions/v1/api/health?a=1', tresc: 'dane' });
    // Adres klienta ustala serwer, a nie nagłówek od klienta.
    expect(zadaniaApi[0]?.naglowki['x-forwarded-for']).toBe('127.0.0.1');
  });

  it.each([
    '/auth/v1/token',
    '/rest/v1/',
    '/graphql/v1',
    '/storage/v1/object',
    '/realtime/v1',
    '/functions/v1/api/health',
    '/project/default',
    '/api/../auth/v1/token',
    '/api/%2e%2e/rest/v1/',
    '/api/..%2f..%2f..%2fauth/v1/token',
    '/api/%2E%2E%5cauth/v1',
    '/api/%252e%252e/auth/v1',
    '//127.0.0.1/auth/v1/token',
    'http://localhost/auth/v1/token',
  ])('nie przekazuje ścieżki Supabase: %s', async (sciezka) => {
    zadaniaApi.length = 0;
    const o = await pobierz(sciezka);
    expect(o.kod).toBeGreaterThanOrEqual(400);
    expect(zadaniaApi).toEqual([]);
  });

  it('odrzuca nieznaną nazwę hosta, a przyjmuje nazwę iMaca', async () => {
    expect((await pobierz('/', { host: 'zly.example.com' })).kod).toBe(421);
    expect((await pobierz('/', { host: `imac.local:${port}` })).kod).toBe(200);
  });

  it('nie otwiera połączeń WebSocket do Supabase', async () => {
    zadaniaApi.length = 0;
    const naglowki = { connection: 'Upgrade', upgrade: 'websocket' };
    await expect(pobierz('/realtime/v1/websocket', { naglowki })).rejects.toThrow();
    await expect(pobierz('/api/health', { naglowki })).rejects.toThrow();
    expect(zadaniaApi).toEqual([]);
  });

  it('niedziałające API daje 502 z kodem błędu', async () => {
    const zajety = createServer();
    const wolny = await nasluchuj(zajety);
    await new Promise((ok) => zajety.close(ok));
    const drugi = utworzSerwer({
      certyfikat,
      nazwy: ['localhost'],
      adresApi: `http://127.0.0.1:${wolny}`,
      aplikacje: [],
    });
    const poprzedni = port;
    port = await nasluchuj(drugi);
    try {
      const o = await pobierz('/api/health');
      expect(o.kod).toBe(502);
      expect(JSON.parse(o.tresc)).toEqual({ kod: 'api_niedostepne' });
    } finally {
      port = poprzedni;
      drugi.close();
    }
  });
});

describe('#108: pomiar zapytań do API', () => {
  it('zapytanie, na które bramka nie odpowiada, ma w pomiarze połączenie i wysłanie, bez pierwszego bajtu', async () => {
    const pomiary: PomiarZapytania[] = [];
    const milczy = createServer((z) => z.resume());
    const drugi = utworzSerwer({
      certyfikat,
      nazwy: ['localhost'],
      adresApi: `http://127.0.0.1:${await nasluchuj(milczy)}`,
      aplikacje: [],
      zapiszPomiar: (p) => pomiary.push(p),
    });
    const portDrugiego = await nasluchuj(drugi);
    try {
      const z = request({
        host: '127.0.0.1', port: portDrugiego, path: '/api/zapisy?token=123456', method: 'POST', servername: 'localhost',
        ca: certyfikat.ca, headers: { host: 'localhost' },
      });
      z.on('error', () => {});
      milczy.once('request', (doBramki) => doBramki.on('end', () => z.destroy()));
      z.end('dane');
      await expect.poll(() => pomiary).toHaveLength(1);
      expect(pomiary[0]).toMatchObject({ metoda: 'POST', sciezka: '/api/zapisy', ponowne: false, stan: 'przerwane' });
      expect(pomiary[0]!.polaczenie).toBeTypeOf('number');
      expect(pomiary[0]!.wyslane).toBeTypeOf('number');
      expect(pomiary[0]!.pierwszyBajt).toBeUndefined();
      expect(JSON.stringify(pomiary)).not.toMatch(/123456|dane/);
    } finally {
      drugi.close();
      milczy.close();
    }
  });

  it('niedziałająca bramka: pomiar bez połączenia', async () => {
    const pomiary: PomiarZapytania[] = [];
    const zajety = createServer();
    const wolny = await nasluchuj(zajety);
    await new Promise((ok) => zajety.close(ok));
    const drugi = utworzSerwer({
      certyfikat, nazwy: ['localhost'], adresApi: `http://127.0.0.1:${wolny}`, aplikacje: [], zapiszPomiar: (p) => pomiary.push(p),
    });
    const poprzedni = port;
    port = await nasluchuj(drugi);
    try {
      expect((await pobierz('/api/health')).kod).toBe(502);
      await expect.poll(() => pomiary).toHaveLength(1);
      expect(pomiary[0]!.polaczenie).toBeUndefined();
    } finally {
      port = poprzedni;
      drugi.close();
    }
  });
});

it('zwykłe HTTP na porcie HTTPS nie dostaje strony', async () => {
  const tresc = await new Promise<string>((ok) => {
    let dane = '';
    const g = connect(port, '127.0.0.1', () => g.write('GET / HTTP/1.1\r\nHost: localhost\r\n\r\n'));
    g.on('data', (c) => (dane += c.toString()));
    g.on('error', () => ok(dane));
    g.on('close', () => ok(dane));
  });
  expect(tresc).not.toContain('STRONA WWW');
});
