import { execFile } from 'node:child_process';
import { randomBytes, X509Certificate } from 'node:crypto';
import { chmod, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const uruchom = promisify(execFile);
const REPO = path.resolve(import.meta.dirname, '..', '..');
const DNI = 397;
const ZAPAS_MS = 7 * 24 * 60 * 60 * 1000;
export const PLIK_CA = 'redacta-ca.crt';

export interface Certyfikat {
  cert: string;
  klucz: string;
  ca: string;
  /** Katalog z plikami; na drugi komputer trafia z niego tylko redacta-ca.crt i manifest. */
  katalog: string;
}

async function wczytaj(katalog: string, nazwa: string): Promise<Certyfikat | undefined> {
  try {
    const [cert, klucz, ca] = await Promise.all(
      ['serwer.crt', 'serwer.key', PLIK_CA].map((p) => readFile(path.join(katalog, p), 'utf8')),
    );
    if (!cert || !klucz || !ca) return undefined;
    const x = new X509Certificate(cert);
    const wazny = Date.parse(x.validTo) > Date.now() + ZAPAS_MS && x.checkHost(nazwa) !== undefined;
    return wazny ? { cert, klucz, ca, katalog } : undefined;
  } catch {
    return undefined;
  }
}

async function utworzPliki(kat: string, nazwa: string) {
  const plik = (n: string) => path.join(kat, n);
  const nazwyDns = [...new Set([nazwa, 'localhost'])].map((n, i) => `DNS.${i + 1} = ${n}`);
  await writeFile(
    plik('ca.cnf'),
    [
      '[req]',
      'distinguished_name = dn',
      'x509_extensions = v3',
      'prompt = no',
      '[dn]',
      `CN = Redacta lokalnie (${nazwa})`,
      '[v3]',
      'basicConstraints = critical, CA:TRUE, pathlen:0',
      'keyUsage = critical, keyCertSign, cRLSign',
      'subjectKeyIdentifier = hash',
      '',
    ].join('\n'),
  );
  await writeFile(
    plik('serwer.cnf'),
    ['[req]', 'distinguished_name = dn', 'prompt = no', '[dn]', `CN = ${nazwa}`, ''].join('\n'),
  );
  await writeFile(
    plik('serwer.ext'),
    [
      'basicConstraints = critical, CA:FALSE',
      'keyUsage = critical, digitalSignature, keyEncipherment',
      'extendedKeyUsage = serverAuth',
      'subjectAltName = @nazwy',
      '[nazwy]',
      ...nazwyDns,
      'IP.1 = 127.0.0.1',
      '',
    ].join('\n'),
  );

  const openssl = (...arg: string[]) => uruchom('openssl', arg, { cwd: kat });
  const dni = String(DNI);
  await openssl(
    ...['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-days', dni],
    ...['-config', 'ca.cnf', '-keyout', 'ca.key', '-out', PLIK_CA],
  );
  await openssl(
    ...['req', '-new', '-newkey', 'rsa:2048', '-nodes', '-sha256'],
    ...['-config', 'serwer.cnf', '-keyout', 'serwer.key', '-out', 'serwer.csr'],
  );
  await openssl(
    ...['x509', '-req', '-sha256', '-days', dni, '-in', 'serwer.csr', '-CA', PLIK_CA, '-CAkey', 'ca.key'],
    ...['-set_serial', `0x01${randomBytes(15).toString('hex')}`, '-extfile', 'serwer.ext', '-out', 'serwer.crt'],
  );
  await chmod(plik('serwer.key'), 0o600);
  // Bez klucza urzędu nikt nie wystawi kolejnego certyfikatu, któremu ufa drugi komputer.
  for (const p of ['ca.key', 'ca.cnf', 'serwer.cnf', 'serwer.ext', 'serwer.csr']) await rm(plik(p));
}

/** Zwraca ważny certyfikat dla nazwy; gdy go nie ma, tworzy lokalny urząd i certyfikat serwera. */
export async function zapewnijCertyfikat(opcje: { katalog: string; nazwa: string }): Promise<Certyfikat> {
  const { nazwa } = opcje;
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i.test(nazwa)) {
    throw new Error(`Niepoprawna nazwa hosta: ${JSON.stringify(nazwa)}`);
  }
  const baza = path.resolve(opcje.katalog);
  if (baza === REPO || baza.startsWith(REPO + path.sep)) {
    throw new Error('Katalog certyfikatów musi być poza repo (REDACTA_CERT_DIR).');
  }
  const cel = path.join(baza, nazwa);
  const gotowy = await wczytaj(cel, nazwa);
  if (gotowy) return gotowy;

  await mkdir(baza, { recursive: true, mode: 0o700 });
  // mkdtemp daje prawa 0700; rename jest niepodzielny, więc równoległy start nie widzi połowy plików.
  const roboczy = await mkdtemp(path.join(baza, '.nowy-'));
  try {
    await utworzPliki(roboczy, nazwa);
    if (!(await wczytaj(cel, nazwa))) {
      await rename(roboczy, cel).catch(async (blad: unknown) => {
        if (await wczytaj(cel, nazwa)) return;
        // Został stary, nieważny komplet dla tej nazwy.
        await rm(cel, { recursive: true, force: true });
        await rename(roboczy, cel).catch(() => {
          throw blad;
        });
      });
    }
  } finally {
    await rm(roboczy, { recursive: true, force: true });
  }
  const nowy = await wczytaj(cel, nazwa);
  if (!nowy) throw new Error(`Nie udało się utworzyć certyfikatu w ${cel}`);
  return nowy;
}
