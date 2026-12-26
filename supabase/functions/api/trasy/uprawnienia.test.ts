import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { czyUprawnienia, SCIEZKA_UPRAWNIEN } from '../../../../packages/kontrakt/src/index.ts';
import {
  CZAS_STARTU, JEDNOSTKA_B, ORGANIZACJA_A, ORGANIZACJA_B, utworzStanowisko, type Stanowisko,
} from '../testy/stanowisko.ts';

let s: Stanowisko;

beforeAll(async () => {
  s = await utworzStanowisko();
}, CZAS_STARTU);
afterAll(() => s?.zamknij());
beforeEach(() => void vi.spyOn(console, 'log').mockImplementation(() => {}));

const uprawnienia = async (k: { token: string; urzadzenie: string }) => {
  const o = await s.wyslij('GET', SCIEZKA_UPRAWNIEN, k);
  return { status: o.status, tresc: (await o.json()) as Record<string, unknown> };
};
const dzien = async (przesuniecie: number) =>
  (
    await s.sql<{ d: string }>("select ((now() at time zone 'Europe/Warsaw')::date + $1::int)::text as d", [przesuniecie])
  )[0]!.d;
const koniecA = async (przesuniecie: number) =>
  s.sql('update redacta.licencje set wazna_od = $2::date - 100, wazna_do = $2::date where organizacja_id = $1', [
    ORGANIZACJA_A,
    await dzien(przesuniecie),
  ]);

it('osoba z licencją dostaje stan, plan, listy i ważność zgodnie z kontraktem', async () => {
  await koniecA(10);
  const o = await uprawnienia(await s.zalogowany());
  expect(o).toEqual({
    status: 200,
    tresc: {
      stan: 'aktywna',
      plan: 'organizacja',
      listy: ['umowa_powierzenia'],
      wazna_do: await dzien(10),
      pelny_dostep_do: await dzien(24),
      organizacja: 'Gmina Przykładowa',
      jednostka: 'Urząd Gminy',
    },
  });
  expect(czyUprawnienia(o.tresc)).toBe(true);
});

it.each([
  [0, 'aktywna'],
  [-1, 'zalegla_platnosc'],
  [-14, 'zalegla_platnosc'],
  [-15, 'wygasla'],
])('licencja z końcem za %i dni ma stan %s', async (przesuniecie, stan) => {
  const k = await s.zalogowany();
  await koniecA(przesuniecie);
  expect(await uprawnienia(k)).toMatchObject({ status: 200, tresc: { stan } });
});

it('W-04/K8: dostęp pokazowy po dacie końca jest od razu wygasły, bez 14 dni', async () => {
  const k = await s.zalogowany({ jednostka: JEDNOSTKA_B });
  const ustaw = async (koniec: number) =>
    s.sql(
      `update redacta.licencje set pokaz_od = $2::date - 10, wazna_od = $2::date - 10, wazna_do = $2::date
       where organizacja_id = $1`,
      [ORGANIZACJA_B, await dzien(koniec)],
    );
  await ustaw(0);
  expect((await uprawnienia(k)).tresc).toMatchObject({
    stan: 'probna',
    plan: 'pokazowy',
    pelny_dostep_do: await dzien(0),
  });
  await ustaw(-1);
  expect((await uprawnienia(k)).tresc).toMatchObject({ stan: 'wygasla', plan: 'pokazowy' });
});

it('konto spoza listy osób i osoba organizacji ze szkicem czekają na dostęp', async () => {
  const czeka = {
    status: 200,
    tresc: {
      stan: 'czeka', plan: null, listy: [], wazna_do: null, pelny_dostep_do: null, organizacja: null, jednostka: null,
    },
  };
  const spozaListy = await uprawnienia(await s.zalogowany({ jednostka: null }));
  expect(spozaListy).toEqual(czeka);
  expect(czyUprawnienia(spozaListy.tresc)).toBe(true);

  const k = await s.zalogowany({ jednostka: JEDNOSTKA_B });
  await s.sql("update redacta.licencje set rodzaj = 'szkic' where organizacja_id = $1", [ORGANIZACJA_B]);
  expect(await uprawnienia(k)).toEqual(czeka);
});

it('cofnięcie osoby i blokada organizacji działają od następnego zapytania', async () => {
  await koniecA(10);
  const k = await s.zalogowany();
  const inny = await s.zalogowany();
  expect((await uprawnienia(k)).status).toBe(200);
  await s.sql("update redacta.osoby set stan = 'cofnieta' where user_id = $1", [k.id]);
  expect(await uprawnienia(k)).toEqual({ status: 403, tresc: { kod: 'brak_dostepu', powod: 'cofniety' } });

  await s.sql("insert into redacta.blokady (organizacja_id, powod) values ($1, 'powód tylko dla ISKT')", [ORGANIZACJA_A]);
  expect(await uprawnienia(inny)).toEqual({ status: 403, tresc: { kod: 'brak_dostepu', powod: 'zablokowana' } });
  await s.sql('delete from redacta.blokady');
});

it('W-14/K1: osoba z organizacji B nie dostaje przez API ani bazę danych organizacji A', async () => {
  const a = await s.zalogowany();
  const b = await s.zalogowany({ jednostka: JEDNOSTKA_B });
  const o = await uprawnienia(b);
  expect(o.status).toBe(200);
  expect(JSON.stringify(o.tresc)).not.toContain('Gmina');

  const { session_id } = JSON.parse(Buffer.from(b.token.split('.')[1]!, 'base64url').toString()) as { session_id: string };
  // Podmieniony poziom aal2 bez drugiego składnika w sesji nic nie daje.
  for (const aal of ['aal1', 'aal2']) {
    const kto = { sub: b.id, session_id, aal };
    const cudze = await s.baza.jakoOsoba(kto, async (q) => [
      ...(await q('select id from redacta.organizacje where id = $1', [ORGANIZACJA_A])),
      ...(await q('select id from redacta.jednostki where organizacja_id = $1', [ORGANIZACJA_A])),
      ...(await q('select id from redacta.osoby where user_id is distinct from $1', [b.id])),
      ...(await q('select user_id from redacta.konta where user_id = $1', [a.id])),
    ]);
    expect(cudze).toEqual([]);
    expect(await s.baza.jakoOsoba(kto, (q) => q('select nazwa from redacta.organizacje'))).toEqual([
      { nazwa: 'Przykładowe Systemy sp. z o.o.' },
    ]);
  }
});

it('odmowa funkcji SQL dochodzi do API jako kod i status HTTP', async () => {
  const k = await s.zalogowany();
  const { session_id } = JSON.parse(Buffer.from(k.token.split('.')[1]!, 'base64url').toString()) as { session_id: string };
  const proba = s.baza.jakoOsoba({ sub: k.id, session_id, aal: 'aal1' }, (q) =>
    q('select redacta.licencja_odblokuj($1)', [ORGANIZACJA_A]),
  );
  await expect(proba).rejects.toMatchObject({ status: 403, tresc: { kod: 'brak_drugiego_skladnika' } });
});

it('rola systemowa nie czyta tabel i nie wykonuje operacji administracyjnych', async () => {
  await expect(s.baza.jakoSystem((q) => q('select * from redacta.osoby'))).rejects.toMatchObject({ code: '42501' });
  await expect(
    s.baza.jakoSystem((q) => q('select redacta.osoba_cofnij(gen_random_uuid())')),
  ).rejects.toMatchObject({ code: '42501' });
});
