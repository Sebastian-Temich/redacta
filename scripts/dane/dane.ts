/**
 * Eksport i import przepisów, list i umów testowych (ADR-001): prawdziwe treści żyją tylko w lokalnej bazie,
 * więc przed `shctl db reset` trafiają do pliku poza publicznym repo. Bez kont, autorów, wyników testów i dziennika.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import {
  bledyTresciListy, bledyUmowyTestowej, RODZAJE_LISTY, type RodzajListy, type TrescListy,
} from '../../packages/kontrakt/src/index.ts';

/** Zapytania jednej transakcji, rolą właściciela schematu. */
export type Sql = (tresc: string, parametry?: string[]) => Promise<Record<string, unknown>[]>;

const FORMAT = 1;
/** Kolejność importu. Kolumny są wymienione wprost, żeby nowa (np. z osobą) nie trafiła do pliku sama. */
const TABELE = {
  regulacje: ['id', 'nazwa', 'numer', 'zrodlo', 'wersja', 'utworzono'],
  przepisy: ['id', 'regulacja_id', 'oznaczenie', 'tresc', 'od', 'do', 'wersja', 'utworzono'],
  listy: ['id', 'nazwa', 'rodzaj', 'utworzono'],
  wersje_list: [
    'id', 'lista_id', 'numer', 'stan', 'tresc', 'rewizja', 'powod', 'poprzednia_id', 'obowiazuje_od', 'utworzono',
  ],
  umowy_testowe: ['id', 'lista_id', 'nazwa', 'fikcyjna', 'tekst', 'oczekiwane', 'oczekiwany_rodzaj', 'rewizja', 'utworzono'],
} as const;
type Tabela = keyof typeof TABELE;
type Wiersz = Record<string, unknown>;

export interface Dane extends Record<Tabela, Wiersz[]> {
  format: number;
  ustawienia: { wlasne_szkice: boolean };
}

const kolumny = (t: Tabela) => TABELE[t].map((k) => `"${k}"`).join(', ');

/** Czy ścieżka albo któryś katalog nad nią jest repo git. */
export function lezyWRepo(sciezka: string): boolean {
  for (let k = sciezka; ; k = path.dirname(k)) {
    // W worktree `.git` jest plikiem.
    if (existsSync(path.join(k, '.git'))) return true;
    if (k === path.dirname(k)) return false;
  }
}

/** Katalog z REDACTA_DANE_DIR. Odmawia, gdy leży w jakimkolwiek repo git, także przez dowiązanie. */
export function katalogDanych(wartosc: string | undefined): string {
  if (!wartosc) throw new Error('Ustaw REDACTA_DANE_DIR w .env.local: katalog poza repo na eksport danych.');
  if (!path.isAbsolute(wartosc)) throw new Error('REDACTA_DANE_DIR musi być pełną ścieżką.');
  let istnieje = path.resolve(wartosc);
  let reszta = '';
  while (!existsSync(istnieje)) {
    reszta = path.join(path.basename(istnieje), reszta);
    istnieje = path.dirname(istnieje);
  }
  const katalog = path.join(realpathSync(istnieje), reszta);
  if (lezyWRepo(katalog)) {
    throw new Error('REDACTA_DANE_DIR leży w repo git. Repo jest publiczne, więc wskaż katalog poza nim.');
  }
  return katalog;
}

export async function eksportuj(sql: Sql): Promise<Dane> {
  const dane = { format: FORMAT } as Dane;
  for (const t of Object.keys(TABELE) as Tabela[]) {
    dane[t] = (
      await sql(`select to_jsonb(w) as w from (select ${kolumny(t)} from redacta.${t} order by id) w`)
    ).map((x) => x.w as Wiersz);
  }
  const [u] = await sql('select wlasne_szkice from redacta.ustawienia');
  dane.ustawienia = { wlasne_szkice: u!.wlasne_szkice as boolean };
  return dane;
}

/** Eksport sprzed W-19 nie ma rodzaju: wszystkie listy były wtedy szczegółowe. */
const rodzajListy = (lista: Wiersz) => (lista.rodzaj ?? 'szczegolowa') as RodzajListy;

/** Sprawdza plik tym samym schematem co panel i serwer. */
function sprawdz(dane: Dane) {
  if (dane?.format !== FORMAT || !(Object.keys(TABELE) as Tabela[]).every((t) => Array.isArray(dane[t]))) {
    throw new Error('To nie jest plik eksportu Redacty w obsługiwanym formacie.');
  }
  const znane = new Set(dane.przepisy.map((p) => p.id));
  const rodzaje = new Map<unknown, RodzajListy>();
  for (const l of dane.listy) {
    const rodzaj = rodzajListy(l);
    if (!RODZAJE_LISTY.includes(rodzaj)) throw new Error(`Lista ${l.id}: niepoprawny rodzaj.`);
    rodzaje.set(l.id, rodzaj);
  }
  for (const w of dane.wersje_list) {
    const tresc = w.tresc as TrescListy;
    // Świeży szkic nie ma jeszcze punktów.
    if (w.stan === 'szkic' && tresc?.punkty?.length === 0) continue;
    const pole =
      bledyTresciListy(tresc, rodzaje.get(w.lista_id))[0]?.pole ??
      tresc.punkty.find((p) => !p.przepisy?.length || p.przepisy.some((id) => !znane.has(id)))?.id;
    if (pole !== undefined) throw new Error(`Lista ${w.lista_id}, wersja ${w.numer}: niepoprawna treść (${pole}).`);
  }
  for (const { id, lista_id, nazwa, fikcyjna, tekst, oczekiwane, oczekiwany_rodzaj } of dane.umowy_testowe) {
    // Pusty rodzaj pomijamy, bo dokument przeglądu ogólnego nie ma tego pola.
    const umowa = { nazwa, fikcyjna, tekst, oczekiwane, ...(oczekiwany_rodzaj == null ? {} : { oczekiwany_rodzaj }) };
    const [blad] = bledyUmowyTestowej(umowa, rodzaje.get(lista_id));
    if (blad) throw new Error(`Umowa testowa ${id}: niepoprawne pole ${blad.pole}.`);
  }
}

/** Import tylko do bazy bez przepisów, wersji i umów, czyli po `shctl db reset`: niczego nie nadpisuje. */
export async function importuj(sql: Sql, dane: Dane) {
  sprawdz(dane);
  const [zajete] = await sql(
    `select 1 where exists (select 1 from redacta.regulacje) or exists (select 1 from redacta.wersje_list)
       or exists (select 1 from redacta.umowy_testowe)`,
  );
  if (zajete) throw new Error('Baza ma już przepisy, listy albo umowy testowe. Import działa tylko po shctl db reset.');
  for (const t of Object.keys(TABELE) as Tabela[]) {
    const wiersze = t === 'listy' ? dane.listy.map((l) => ({ ...l, rodzaj: rodzajListy(l) })) : dane[t];
    // Zmianę rodzaju listy, która już jest w bazie, odrzuca wyzwalacz.
    await sql(
      `insert into redacta.${t} (${kolumny(t)})
       select ${kolumny(t)} from jsonb_populate_recordset(null::redacta.${t}, $1::text::jsonb)
       ${t === 'listy' ? `on conflict (id) do update
         set nazwa = excluded.nazwa, rodzaj = excluded.rodzaj, utworzono = excluded.utworzono` : ''}`,
      [JSON.stringify(wiersze)],
    );
  }
  await sql('update redacta.ustawienia set wlasne_szkice = $1::text::boolean', [String(dane.ustawienia.wlasne_szkice)]);
}

const PLIK = /^redacta-dane-[\dTZ-]+\.json$/;

export function zapiszPlik(katalog: string, dane: Dane, teraz = new Date()): string {
  mkdirSync(katalog, { recursive: true, mode: 0o700 });
  const plik = path.join(katalog, `redacta-dane-${teraz.toISOString().replace(/[:.]/g, '-')}.json`);
  // `wx`: nie nadpisuje istniejącej kopii.
  writeFileSync(plik, `${JSON.stringify(dane, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
  return plik;
}

/** Wskazany plik albo najnowszy eksport z katalogu. */
export function wczytajPlik(katalog: string, wskazany?: string): { plik: string; dane: Dane } {
  const nazwa = wskazany ?? (existsSync(katalog) ? readdirSync(katalog).filter((p) => PLIK.test(p)).sort().at(-1) : undefined);
  if (!nazwa) throw new Error(`Brak eksportu w ${katalog}. Najpierw uruchom: pnpm dane:eksport`);
  const plik = path.resolve(katalog, nazwa);
  return { plik, dane: JSON.parse(readFileSync(plik, 'utf8')) as Dane };
}

export const podsumowanie = (d: Dane) =>
  `regulacje: ${d.regulacje.length}, przepisy: ${d.przepisy.length}, listy: ${d.listy.length}, ` +
  `wersje: ${d.wersje_list.length}, umowy testowe: ${d.umowy_testowe.length}`;

/** Praca w jednej transakcji. Z `zapisz: false` transakcja jest na końcu cofana. */
export type WBazie = <W>(praca: (sql: Sql) => Promise<W>, opcje?: { zapisz?: boolean }) => Promise<W>;

/** Zawsze baza lokalnego Supabase z config.toml; jej hasło jest stałe i publicznie znane. */
export const wLokalnejBazie: WBazie = async <W>(praca: (sql: Sql) => Promise<W>, { zapisz = true } = {}): Promise<W> => {
  const baza = postgres({
    host: '127.0.0.1', port: 55622, database: 'postgres', username: 'postgres', password: 'postgres',
    max: 1, connect_timeout: 10, onnotice: () => {},
  });
  const cofnij = new Error('cofnięcie transakcji');
  let wynik!: W;
  try {
    await baza.begin('isolation level repeatable read', async (tx) => {
      wynik = await praca(async (tresc, parametry = []) => [...(await tx.unsafe(tresc, parametry))]);
      if (!zapisz) throw cofnij;
    });
  } catch (blad) {
    if (blad !== cofnij) throw blad;
  } finally {
    await baza.end();
  }
  return wynik;
};

export function uruchom(praca: () => Promise<void>) {
  praca().catch((blad: unknown) => {
    console.error(blad instanceof Error ? blad.message : blad);
    process.exit(1);
  });
}
