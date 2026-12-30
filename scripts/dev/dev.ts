/**
 * Jeden adres HTTPS dla serwisu (/), panelu ISKT (/iskt/), panelu Worda (/panel/) i API (/api/).
 *
 *   pnpm dev         serwery deweloperskie, tylko 127.0.0.1
 *   pnpm podglad     zbudowane aplikacje, tylko 127.0.0.1
 *   pnpm dev:siec    zbudowane aplikacje dostępne w sieci lokalnej pod NAZWA.local
 *   pnpm proba       jak podgląd, ale sam buduje wersję z ekranem „Próba”
 *   pnpm proba:siec  jak dev:siec, z ekranem „Próba”
 */
import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import path from 'node:path';
import { PLIK_CA, zapewnijCertyfikat } from './certyfikat.ts';
import { czytajUstawienia, REPO, srodowiskoBudowania, wczytajEnvLocal } from './ustawienia.ts';
import { manifestDlaAdresu, PLIK_MANIFESTU } from './manifest.ts';
import { zapisDoPliku, ZMIENNA_PLIKU } from './pomiar-api.ts';
import { adresNasluchu, utworzSerwer, type OpcjeSerwera } from './serwer.ts';

type Aplikacje = OpcjeSerwera['aplikacje'];

function wolnyPort(): Promise<number> {
  return new Promise((ok, blad) => {
    const s = createServer();
    s.on('error', blad);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => ok(port));
    });
  });
}

function zbudowane(): Aplikacje {
  const dist = (app: string) => path.join(REPO, 'apps', app, 'dist');
  return [
    { prefiks: '/panel/', zrodlo: { katalog: dist('panel'), spa: true } },
    { prefiks: '/iskt/', zrodlo: { katalog: dist('iskt'), spa: true } },
    { prefiks: '/', zrodlo: { katalog: dist('www'), spa: false } },
  ];
}

async function deweloperskie(): Promise<Aplikacje> {
  const vite = await import('vite');
  const astro = await import('astro');
  const uruchomVite = async (app: string) => {
    const port = await wolnyPort();
    const s = await vite.createServer({
      root: path.join(REPO, 'apps', app),
      server: { host: '127.0.0.1', port, strictPort: true },
    });
    await s.listen();
    return { port };
  };
  const panel = await uruchomVite('panel');
  const iskt = await uruchomVite('iskt');
  const www = await astro.dev({
    root: path.join(REPO, 'apps', 'www'),
    server: { host: '127.0.0.1', port: await wolnyPort() },
  });
  return [
    { prefiks: '/panel/', zrodlo: panel },
    { prefiks: '/iskt/', zrodlo: iskt },
    { prefiks: '/', zrodlo: { port: www.address.port } },
  ];
}

async function start() {
  wczytajEnvLocal();
  const u = czytajUstawienia(process.argv.slice(2), process.env);

  if (u.siec || u.proba) {
    // W sieci tylko zbudowane pliki: serwer deweloperski Vite podaje źródła z całego repo.
    const env = srodowiskoBudowania(u, process.env);
    const wynik = spawnSync('pnpm', ['build'], { cwd: REPO, stdio: 'inherit', env });
    if (wynik.status !== 0) throw new Error('Budowanie aplikacji nie powiodło się.');
  }

  const certyfikat = await zapewnijCertyfikat({ katalog: u.katalogCertyfikatow, nazwa: u.nazwa });
  const adres = `https://${u.nazwa}:${u.port}`;
  const manifest = path.join(certyfikat.katalog, PLIK_MANIFESTU);
  // `pnpm dev` też ma ekran „Próba” (apps/panel/vite.config.ts).
  await writeFile(manifest, await manifestDlaAdresu(adres, { proba: u.proba || !u.zbudowane }));

  const plikPomiarow = process.env[ZMIENNA_PLIKU];
  const serwer = utworzSerwer({
    certyfikat,
    nazwy: [...new Set([u.nazwa, 'localhost', '127.0.0.1'])],
    adresApi: u.adresSupabase,
    aplikacje: u.zbudowane ? zbudowane() : await deweloperskie(),
    // Tylko w testach E2E (playwright.config.ts).
    zapiszPomiar: plikPomiarow ? zapisDoPliku(plikPomiarow) : undefined,
  });
  await new Promise<void>((ok, blad) => {
    serwer.once('error', blad);
    serwer.listen(u.port, adresNasluchu(u.siec), ok);
  });

  console.log(`\nSerwis:       ${adres}/`);
  console.log(`Panel ISKT:   ${adres}/iskt/`);
  console.log(`Panel Worda:  ${adres}/panel/`);
  console.log(`Certyfikat:   ${path.join(certyfikat.katalog, PLIK_CA)}`);
  console.log(`Manifest:     ${manifest}`);
  if (u.siec) {
    console.log('\nTryb sieci lokalnej: adres widzą inne komputery w tej sieci. Wyłącz go skrótem Ctrl+C.');
    console.log('Na drugi komputer przenieś tylko certyfikat i manifest, bez pliku serwer.key.');
  }
}

for (const sygnal of ['SIGINT', 'SIGTERM'] as const) process.on(sygnal, () => process.exit(0));

start().catch((blad: unknown) => {
  console.error(blad instanceof Error ? blad.message : blad);
  process.exit(1);
});
