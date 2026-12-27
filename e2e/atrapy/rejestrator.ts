import { createServer, request } from 'node:http';
import type { AddressInfo, Server } from 'node:net';
import path from 'node:path';
import { zapewnijCertyfikat } from '../../scripts/dev/certyfikat.ts';
import { utworzSerwer } from '../../scripts/dev/serwer.ts';
import { czytajUstawienia, REPO } from '../../scripts/dev/ustawienia.ts';

/** Co doszło do API i co API odpowiedziało, niezależnie od tego, co pokazuje przeglądarka. */
export interface NaLaczu {
  sciezka: string;
  znacznik: string | undefined;
  status: number;
  cacheControl: string | undefined;
  bajty: number;
}

const nasluchuj = (s: Server) =>
  new Promise<number>((ok) => s.listen(0, '127.0.0.1', () => ok((s.address() as AddressInfo).port)));

/** Zbudowany panel pod osobnym adresem: ten sam serwer co w `pnpm podglad`, a przed Supabase zapis ruchu. */
export async function panelZRejestratorem() {
  const u = czytajUstawienia([], {});
  const ruch: NaLaczu[] = [];
  const rejestrator = createServer((zadanie, odpowiedz) => {
    const cel = new URL(zadanie.url ?? '/', u.adresSupabase);
    const dalej = request(cel, { method: zadanie.method, headers: { ...zadanie.headers, host: cel.host } }, (wynik) => {
      const czesci: Buffer[] = [];
      wynik.on('data', (c: Buffer) => czesci.push(c));
      wynik.on('end', () => {
        const tresc = Buffer.concat(czesci);
        ruch.push({
          sciezka: cel.pathname.replace('/functions/v1', ''),
          znacznik: zadanie.headers['if-none-match'],
          status: wynik.statusCode ?? 0,
          cacheControl: wynik.headers['cache-control'],
          bajty: tresc.length,
        });
        const naglowki = { ...wynik.headers };
        // Treść wysyłamy w całości, więc bez podziału na kawałki.
        delete naglowki['transfer-encoding'];
        odpowiedz.writeHead(wynik.statusCode ?? 502, naglowki).end(tresc);
      });
    });
    dalej.on('error', () => odpowiedz.writeHead(502).end());
    zadanie.pipe(dalej);
  });
  const serwer = utworzSerwer({
    certyfikat: await zapewnijCertyfikat({ katalog: u.katalogCertyfikatow, nazwa: u.nazwa }),
    nazwy: ['localhost'],
    adresApi: `http://127.0.0.1:${await nasluchuj(rejestrator)}`,
    aplikacje: [{ prefiks: '/panel/', zrodlo: { katalog: path.join(REPO, 'apps/panel/dist'), spa: true } }],
  });
  const port = await nasluchuj(serwer);
  return {
    adres: `https://localhost:${port}`,
    ruch,
    zamknij() {
      for (const s of [serwer, rejestrator]) {
        s.close();
        s.closeAllConnections();
      }
    },
  };
}
