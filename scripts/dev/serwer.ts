import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { request, type IncomingHttpHeaders, type IncomingMessage, type ServerResponse } from 'node:http';
import { createServer, type Server } from 'node:https';
import path from 'node:path';
import type { Duplex } from 'node:stream';
import type { Certyfikat } from './certyfikat.ts';
import { rozpocznijPomiar, type Pomiar, type PomiarZapytania } from './pomiar-api.ts';

/** Zbudowana aplikacja z katalogu albo serwer deweloperski na 127.0.0.1. */
export type Zrodlo = { katalog: string; spa: boolean } | { port: number };

export interface OpcjeSerwera {
  certyfikat: Pick<Certyfikat, 'cert' | 'klucz'>;
  /** Dozwolone nazwy w nagłówku Host. */
  nazwy: string[];
  /** Adres lokalnego Supabase; serwer woła wyłącznie jego funkcję `api`. */
  adresApi: string;
  /** Kolejność ma znaczenie: wygrywa pierwszy pasujący prefiks. */
  aplikacje: { prefiks: string; zrodlo: Zrodlo }[];
  /** Dostaje zapytania do API wolne albo bez odpowiedzi (#108). Bez tej opcji serwer nie mierzy. */
  zapiszPomiar?: (p: PomiarZapytania) => void;
}

// Ścieżki bramki Supabase i Studio. Serwer i tak przekazuje tylko /api/, a jawna odmowa chroni przed
// pomyłką w kolejnych zadaniach (ADR-001, ADR-002).
const ZABLOKOWANE = new Set(
  ['auth', 'rest', 'rest-admin', 'graphql', 'storage', 'realtime', 'functions', 'analytics', 'pg', 'project', 'mcp'],
);

const TYPY: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
};

const NAGLOWKI_POLACZENIA = [
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
];

export function adresNasluchu(siec: boolean): string {
  return siec ? '0.0.0.0' : '127.0.0.1';
}

type Trasa =
  | { cel: 'odmowa'; kod: number }
  | { cel: 'przekierowanie'; adres: string }
  | { cel: 'api'; sciezka: string }
  | { cel: 'aplikacja'; prefiks: string; zrodlo: Zrodlo; sciezka: string; url: string };

function wyznaczTrase(opcje: OpcjeSerwera, zadanie: IncomingMessage): Trasa {
  const host = (zadanie.headers.host ?? '').replace(/:\d+$/, '').toLowerCase();
  if (!opcje.nazwy.some((n) => n.toLowerCase() === host)) return { cel: 'odmowa', kod: 421 };

  const surowa = zadanie.url ?? '';
  // Tylko postać „/ścieżka”: bez adresów bezwzględnych i „//host”.
  if (!/^\/(?!\/)/.test(surowa) || surowa.includes('\\')) return { cel: 'odmowa', kod: 400 };
  const url = new URL(surowa, 'http://serwer');

  let sciezka: string;
  try {
    sciezka = decodeURIComponent(url.pathname);
  } catch {
    return { cel: 'odmowa', kod: 400 };
  }
  // Zakodowany ukośnik albo procent mógłby po drugiej stronie wyjść poza /api/ lub poza katalog.
  if (/%(2f|5c|25|00)/i.test(url.pathname)) return { cel: 'odmowa', kod: 400 };
  if (ZABLOKOWANE.has(sciezka.split('/')[1]?.toLowerCase() ?? '')) return { cel: 'odmowa', kod: 404 };

  if (sciezka === '/api' || sciezka.startsWith('/api/')) {
    return { cel: 'api', sciezka: `/functions/v1${url.pathname}${url.search}` };
  }
  for (const { prefiks, zrodlo } of opcje.aplikacje) {
    if (prefiks !== '/' && sciezka === prefiks.slice(0, -1)) {
      return { cel: 'przekierowanie', adres: `${prefiks}${url.search}` };
    }
    if (sciezka.startsWith(prefiks)) {
      const wAplikacji = sciezka.slice(prefiks.length);
      return { cel: 'aplikacja', prefiks, zrodlo, sciezka: wAplikacji, url: `${url.pathname}${url.search}` };
    }
  }
  return { cel: 'odmowa', kod: 404 };
}

function odpowiedzBledem(odpowiedz: ServerResponse, kod: number, tresc: string) {
  if (odpowiedz.headersSent) {
    odpowiedz.destroy();
    return;
  }
  odpowiedz.writeHead(kod, { 'content-type': 'application/json; charset=utf-8' });
  odpowiedz.end(JSON.stringify({ kod: tresc }));
}

function bezNaglowkowPolaczenia(naglowki: IncomingHttpHeaders): IncomingHttpHeaders {
  const wynik = { ...naglowki };
  for (const n of NAGLOWKI_POLACZENIA) delete wynik[n];
  return wynik;
}

let licznikProby = 0;
function przekaz(zadanie: IncomingMessage, odpowiedz: ServerResponse, cel: URL, kodBledu: string, pomiar?: Pomiar) {
  const dalej = request(
    cel,
    {
      method: zadanie.method,
      headers: {
        ...bezNaglowkowPolaczenia(zadanie.headers),
        host: cel.host,
        'x-forwarded-for': zadanie.socket.remoteAddress ?? '',
        'x-forwarded-host': zadanie.headers.host ?? '',
        'x-forwarded-proto': 'https',
      },
    },
    (wynik) => {
      pomiar?.pierwszyBajt(wynik.statusCode ?? 502);
      odpowiedz.writeHead(wynik.statusCode ?? 502, bezNaglowkowPolaczenia(wynik.headers));
      wynik.pipe(odpowiedz);
      wynik.on('error', () => odpowiedz.destroy());
    },
  );
  dalej.setTimeout(60_000, () => dalej.destroy(new Error('limit czasu')));
  dalej.on('error', () => odpowiedzBledem(odpowiedz, 502, kodBledu));
  if (pomiar) {
    dalej.on('socket', (gniazdo) => {
      if (gniazdo.connecting) gniazdo.once('connect', () => pomiar.polaczenie(false));
      else pomiar.polaczenie(true);
    });
    dalej.on('finish', () => pomiar.wyslane());
  }
  odpowiedz.on('close', () => {
    pomiar?.koniec(odpowiedz.writableFinished);
    dalej.destroy();
  });
  // PRÓBA #108, do cofnięcia: co 40. zapytanie do API stoi 14,5 s.
  if (pomiar && process.env.REDACTA_PROBA_OPOZNIENIE && ++licznikProby % 40 === 20) {
    setTimeout(() => zadanie.pipe(dalej), 14_500);
    return;
  }
  zadanie.pipe(dalej);
}

async function znajdzPlik(katalog: string, sciezka: string): Promise<string | undefined> {
  const pelna = path.resolve(katalog, sciezka);
  if (pelna !== katalog && !pelna.startsWith(katalog + path.sep)) return undefined;
  for (const kandydat of [pelna, `${pelna}.html`, path.join(pelna, 'index.html')]) {
    const s = await stat(kandydat).catch(() => undefined);
    if (s?.isFile()) return kandydat;
  }
  return undefined;
}

/** Rozszerzenie pliku ma literę (.js, .woff2). Numer wersji w adresie strony, np. /wersje/1.0, to nie plik. */
const toPlik = (sciezka: string) => /[a-z]/i.test(path.extname(sciezka));

async function podajPlik(
  zadanie: IncomingMessage,
  odpowiedz: ServerResponse,
  zrodlo: { katalog: string; spa: boolean },
  sciezka: string,
) {
  if (zadanie.method !== 'GET' && zadanie.method !== 'HEAD') {
    odpowiedzBledem(odpowiedz, 405, 'niedozwolona_metoda');
    return;
  }
  const katalog = path.resolve(zrodlo.katalog);
  let kod = 200;
  let plik = await znajdzPlik(katalog, sciezka);
  if (!plik && zrodlo.spa && !toPlik(sciezka)) plik = await znajdzPlik(katalog, 'index.html');
  if (!plik) {
    kod = 404;
    if (!zrodlo.spa) plik = await znajdzPlik(katalog, '404.html');
  }
  if (!plik) {
    odpowiedzBledem(odpowiedz, 404, 'nie_znaleziono');
    return;
  }
  odpowiedz.writeHead(kod, {
    'content-type': TYPY[path.extname(plik)] ?? 'application/octet-stream',
    'cache-control': 'no-cache',
    'referrer-policy': 'same-origin',
    'x-content-type-options': 'nosniff',
  });
  if (zadanie.method === 'HEAD') {
    odpowiedz.end();
    return;
  }
  createReadStream(plik)
    .on('error', () => odpowiedz.destroy())
    .pipe(odpowiedz);
}

/** WebSocket jest potrzebny tylko do odświeżania stron w `pnpm dev`. */
function przekazWebSocket(opcje: OpcjeSerwera, zadanie: IncomingMessage, gniazdo: Duplex, poczatek: Buffer) {
  gniazdo.on('error', () => gniazdo.destroy());
  const trasa = wyznaczTrase(opcje, zadanie);
  if (trasa.cel !== 'aplikacja' || !('port' in trasa.zrodlo)) {
    gniazdo.destroy();
    return;
  }
  const { port } = trasa.zrodlo;
  const dalej = request({
    host: '127.0.0.1',
    port,
    path: trasa.url,
    headers: { ...zadanie.headers, host: `localhost:${port}` },
  });
  dalej.on('error', () => gniazdo.destroy());
  dalej.on('response', () => gniazdo.destroy());
  dalej.on('upgrade', (wynik, drugie, reszta) => {
    const naglowki = Object.entries(wynik.headers).map(([n, w]) => `${n}: ${String(w)}`);
    gniazdo.write(['HTTP/1.1 101 Switching Protocols', ...naglowki, '', ''].join('\r\n'));
    if (reszta.length) gniazdo.write(reszta);
    if (poczatek.length) drugie.write(poczatek);
    drugie.on('error', () => gniazdo.destroy());
    drugie.on('close', () => gniazdo.destroy());
    gniazdo.on('close', () => drugie.destroy());
    drugie.pipe(gniazdo).pipe(drugie);
  });
  dalej.end();
}

export function utworzSerwer(opcje: OpcjeSerwera): Server {
  const serwer = createServer(
    { cert: opcje.certyfikat.cert, key: opcje.certyfikat.klucz },
    (zadanie, odpowiedz) => {
      const trasa = wyznaczTrase(opcje, zadanie);
      switch (trasa.cel) {
        case 'odmowa':
          odpowiedzBledem(odpowiedz, trasa.kod, trasa.kod === 404 ? 'nie_znaleziono' : 'niepoprawne_zadanie');
          return;
        case 'przekierowanie':
          odpowiedz.writeHead(308, { location: trasa.adres }).end();
          return;
        case 'api':
          przekaz(
            zadanie, odpowiedz, new URL(trasa.sciezka, opcje.adresApi), 'api_niedostepne',
            opcje.zapiszPomiar && rozpocznijPomiar(zadanie.method ?? '', trasa.sciezka.replace('/functions/v1', ''), opcje.zapiszPomiar),
          );
          return;
        case 'aplikacja':
          if ('port' in trasa.zrodlo) {
            const cel = new URL(trasa.url, `http://127.0.0.1:${trasa.zrodlo.port}`);
            przekaz(zadanie, odpowiedz, cel, 'aplikacja_niedostepna');
          } else {
            podajPlik(zadanie, odpowiedz, trasa.zrodlo, trasa.sciezka).catch(() =>
              odpowiedzBledem(odpowiedz, 500, 'blad_serwera'),
            );
          }
      }
    },
  );
  serwer.on('upgrade', (zadanie, gniazdo, poczatek) => przekazWebSocket(opcje, zadanie, gniazdo, poczatek));
  return serwer;
}
