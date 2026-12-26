import { X509Certificate } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { zapewnijCertyfikat } from './certyfikat.ts';

let katalog: string;
beforeEach(async () => {
  katalog = await mkdtemp(path.join(tmpdir(), 'redacta-cert-'));
});
afterEach(() => rm(katalog, { recursive: true, force: true }));

it('certyfikat jest dla NAZWA.local i localhost, podpisany przez lokalny urząd', async () => {
  const c = await zapewnijCertyfikat({ katalog, nazwa: 'imac.local' });
  const serwer = new X509Certificate(c.cert);
  const urzad = new X509Certificate(c.ca);
  expect(serwer.checkHost('imac.local')).toBe('imac.local');
  expect(serwer.checkHost('localhost')).toBe('localhost');
  expect(serwer.checkIP('127.0.0.1')).toBe('127.0.0.1');
  expect(serwer.checkHost('inny.local')).toBeUndefined();
  expect(serwer.ca).toBe(false);
  expect(urzad.ca).toBe(true);
  expect(serwer.verify(urzad.publicKey)).toBe(true);
});

it('klucz serwera czyta tylko właściciel, a klucz urzędu nie zostaje na dysku', async () => {
  const c = await zapewnijCertyfikat({ katalog, nazwa: 'localhost' });
  const pliki = (await readdir(c.katalog)).sort();
  expect(pliki).toEqual(['redacta-ca.crt', 'serwer.crt', 'serwer.key']);
  expect((await stat(path.join(c.katalog, 'serwer.key'))).mode & 0o077).toBe(0);
  expect((await stat(c.katalog)).mode & 0o077).toBe(0);
});

it('drugie uruchomienie używa tego samego certyfikatu', async () => {
  const a = await zapewnijCertyfikat({ katalog, nazwa: 'localhost' });
  const b = await zapewnijCertyfikat({ katalog, nazwa: 'localhost' });
  expect(b.cert).toBe(a.cert);
});

it('dwa równoczesne uruchomienia dostają zgodną parę klucza i certyfikatu', async () => {
  const wyniki = await Promise.all([
    zapewnijCertyfikat({ katalog, nazwa: 'localhost' }),
    zapewnijCertyfikat({ katalog, nazwa: 'localhost' }),
  ]);
  const naDysku = await readFile(path.join(katalog, 'localhost', 'serwer.crt'), 'utf8');
  for (const w of wyniki) expect(w.cert).toBe(naDysku);
});

it('odmawia zapisu w repo i nazwy, która nie jest nazwą hosta', async () => {
  const wRepo = path.join(import.meta.dirname, '..', '..', 'certyfikaty');
  await expect(zapewnijCertyfikat({ katalog: wRepo, nazwa: 'localhost' })).rejects.toThrow('poza repo');
  await expect(zapewnijCertyfikat({ katalog, nazwa: '../x' })).rejects.toThrow('nazwa');
  await expect(zapewnijCertyfikat({ katalog, nazwa: 'a.local\nDNS.9=b' })).rejects.toThrow('nazwa');
});
