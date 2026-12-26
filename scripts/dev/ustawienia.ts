import { homedir, hostname } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

export const REPO = path.resolve(import.meta.dirname, '..', '..');
export const PORT_DOMYSLNY = 3443;

export interface Ustawienia {
  siec: boolean;
  zbudowane: boolean;
  /** Wersja z ekranem „Próba” (W-01). */
  proba: boolean;
  /** Nazwa hosta w certyfikacie, manifeście i adresie. */
  nazwa: string;
  port: number;
  katalogCertyfikatow: string;
  adresSupabase: string;
}

/** Wczytuje .env.local, jeśli jest. Zmienne ustawione w powłoce mają pierwszeństwo. */
export function wczytajEnvLocal() {
  try {
    process.loadEnvFile(path.join(REPO, '.env.local'));
  } catch (blad) {
    const kod = (blad as NodeJS.ErrnoException).code;
    if (kod !== 'ENOENT') console.warn(`Pomijam .env.local: brak dostępu (${kod}).`);
  }
}

/** Zmienne dla `pnpm build`. REDACTA_PROBA zależy tylko od polecenia, a nie od powłoki ani .env.local. */
export function srodowiskoBudowania<T extends Record<string, string | undefined>>(u: Ustawienia, env: T) {
  return { ...env, REDACTA_PROBA: u.proba ? '1' : '' };
}

export function czytajUstawienia(
  argumenty: string[],
  env: Record<string, string | undefined>,
  nazwaKomputera = hostname(),
): Ustawienia {
  const { values } = parseArgs({
    args: argumenty,
    options: {
      siec: { type: 'boolean', default: false },
      zbudowane: { type: 'boolean', default: false },
      proba: { type: 'boolean', default: false },
      nazwa: { type: 'string' },
      port: { type: 'string' },
      certyfikaty: { type: 'string' },
    },
  });
  const port = Number(values.port ?? (env.REDACTA_PORT || PORT_DOMYSLNY));
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Niepoprawny port (REDACTA_PORT).');

  let nazwa = 'localhost';
  if (values.siec) {
    const pelna = values.nazwa || env.REDACTA_NAZWA_SIECI || nazwaKomputera;
    nazwa = `${pelna.replace(/\.local$/i, '').split('.')[0]}.local`.toLowerCase();
  }
  return {
    siec: values.siec,
    zbudowane: values.zbudowane || values.siec || values.proba,
    proba: values.proba,
    nazwa,
    port,
    katalogCertyfikatow:
      values.certyfikaty || env.REDACTA_CERT_DIR || path.join(homedir(), '.redacta', 'certyfikaty'),
    adresSupabase: env.SUPABASE_URL || 'http://127.0.0.1:55621',
  };
}
