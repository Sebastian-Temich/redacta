/**
 * Zakłada pierwsze konto administratora panelu ISKT (W-05 Z2). Działa tylko, gdy żadnego administratora nie ma.
 *
 *   pnpm administrator --email adres@przyklad.pl --imie "Imię Nazwisko"
 *
 * Hasło polecenie czyta z klawiatury (bez pokazywania) albo ze standardowego wejścia, nigdy z argumentów:
 * te zostają w historii powłoki. Drugi składnik włącza się przy pierwszym logowaniu w /iskt/.
 */
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import postgres from 'postgres';
import { utworzAuthAdmin, type AuthAdmin } from '../../supabase/functions/api/auth-admin.ts';
import { wczytajEnvLocal } from './ustawienia.ts';

/** Zapytanie rolą właściciela schematu: przed założeniem konta nie ma jeszcze żadnej sesji. */
export type Sql = (tresc: string, parametry?: string[]) => Promise<Record<string, unknown>[]>;

export interface DaneAdministratora {
  email: string;
  imie: string;
  haslo: string;
}

const ISTNIEJE = 'Administrator już istnieje. Kolejne konta dodaje się w panelu ISKT, w zakładce „Konta ISKT”.';

export async function zalozPierwszegoAdministratora(auth: AuthAdmin, sql: Sql, dane: DaneAdministratora) {
  const email = dane.email.trim().toLowerCase();
  const imie = dane.imie.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Podaj poprawny adres: --email adres@przyklad.pl');
  if (imie.length < 2 || imie.length > 120) throw new Error('Podaj imię i nazwisko: --imie "Imię Nazwisko"');
  // Supabase Auth liczy górny limit w bajtach.
  if (dane.haslo.length < 12 || Buffer.byteLength(dane.haslo) > 72) throw new Error('Hasło musi mieć od 12 do 72 znaków.');

  const administratorzy = await sql("select 1 from redacta.role_iskt where rola = 'administrator' limit 1");
  if (administratorzy.length > 0) throw new Error(ISTNIEJE);

  const konto = await auth.utworz({ email, password: dane.haslo, email_confirm: true });
  if (!konto.ok) {
    throw new Error(
      konto.kod === 'email_exists'
        ? 'Konto z tym adresem już istnieje. Podaj inny adres.'
        : `Supabase Auth odrzucił konto (${konto.kod || konto.status}).`,
    );
  }
  try {
    await sql('select redacta.pierwszy_administrator($1::text::uuid, $2::text)', [konto.dane.id, imie]);
  } catch (blad) {
    // Bez roli konto jest bezużyteczne i blokowałoby ponowną próbę z tym adresem.
    await auth.usun(konto.dane.id);
    if (blad instanceof Error && blad.message === 'administrator_istnieje') throw new Error(ISTNIEJE, { cause: blad });
    throw blad;
  }
}

async function wczytajHaslo(): Promise<string> {
  if (!process.stdin.isTTY) {
    let tekst = '';
    for await (const czesc of process.stdin) tekst += String(czesc);
    return tekst.replace(/\r?\n$/, '');
  }
  process.stdout.write('Hasło (od 12 znaków, nie będzie widoczne): ');
  const cisza = new Writable({ write: (_czesc, _kodowanie, gotowe) => gotowe() });
  const wejscie = createInterface({ input: process.stdin, output: cisza, terminal: true });
  try {
    return await wejscie.question('');
  } finally {
    wejscie.close();
    process.stdout.write('\n');
  }
}

async function start() {
  const { values } = parseArgs({ options: { email: { type: 'string' }, imie: { type: 'string' } } });
  wczytajEnvLocal();
  const klucz = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!klucz) {
    throw new Error('Brak SUPABASE_SERVICE_ROLE_KEY w .env.local. Wartość podaje: shctl db status --projekt redacta');
  }
  const haslo = await wczytajHaslo();
  // Zawsze baza lokalnego Supabase z config.toml; jej hasło jest stałe i publicznie znane.
  const baza = postgres({
    host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres',
    max: 1, connect_timeout: 10, onnotice: () => {},
  });
  try {
    await zalozPierwszegoAdministratora(
      utworzAuthAdmin(process.env.SUPABASE_URL || 'http://127.0.0.1:55621', klucz),
      async (tresc, parametry = []) => [...(await baza.unsafe(tresc, parametry))],
      { email: values.email ?? '', imie: values.imie ?? '', haslo },
    );
  } finally {
    await baza.end();
  }
  console.log('Konto administratora jest gotowe. Zaloguj się w panelu ISKT (/iskt/) i włącz kod z aplikacji.');
}

if (import.meta.main) {
  start().catch((blad: unknown) => {
    console.error(blad instanceof Error ? blad.message : blad);
    process.exit(1);
  });
}
