/** Przegląd ogólny po stronie serwera (W-18, W-19, ADR-011, ADR-012): redakcja, reguły dla Worda i zapis z grupą. */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import ogolnaPrzykladowa from '../../../../packages/silnik/dane/lista-ogolna-przykladowa.json';
import listaPrzykladowa from '../../../../packages/silnik/dane/lista-przykladowa.json';
import kompletna from '../../../../packages/silnik/dane/umowa-przykladowa-1-kompletna.json';
import {
  czyHistoria, czyHistoriaWersji2, czyPaczkaList, czyPaczkaListWersji2, SCIEZKA_LIST, SCIEZKA_LIST_WERSJI_2,
  SCIEZKA_SPRAWDZEN, SCIEZKA_SPRAWDZEN_WERSJI_2, SCIEZKA_STARTU, sciezkaDecyzji, sciezkaWzoru, SCIEZKI_DOSTEPU,
  SCIEZKI_KONTA, ZGODY_DEMO, type KontoPanelu, type NoweSprawdzenieWersji2, type PaczkaListWersji2,
  type SprawdzenieZHistoriiWersji2, type TrescListy, type WersjaListy,
} from '../../../../packages/kontrakt/src/index.ts';
import { utworzApi } from '../app.ts';
import { CZAS_STARTU, JEDNOSTKA_A, ORGANIZACJA_A, utworzStanowisko, type Stanowisko } from '../testy/stanowisko.ts';

type Osoba = { id: string; token: string; urzadzenie: string };
const OGOLNA = 'przeglad_testowy';
const LISTA = 'umowa_powierzenia';
const JEDNOSTKA_A2 = '00000000-0000-4000-8000-000000000012';
const PRZEPIS = '00000000-0000-4000-8000-0000000000d1';
const log: string[] = [];
let s: Stanowisko;
let ekspert: Osoba;
let zatwierdzajacy: Osoba;
let administrator: Osoba;

const zPrzepisami = (t: unknown, zmiana: (t: TrescListy) => void = () => {}): TrescListy => {
  const tresc = structuredClone(t) as TrescListy;
  for (const p of tresc.punkty) p.przepisy = [PRZEPIS];
  zmiana(tresc);
  return tresc;
};
const ogolna = (zmiana?: (t: TrescListy) => void) => zPrzepisami(ogolnaPrzykladowa, zmiana);
const szczegolowa = (zmiana?: (t: TrescListy) => void) => zPrzepisami(listaPrzykladowa, zmiana);
const ROZPOZNANIE = { tytul: ['umowa powierzenia'], tresc: [] };

beforeAll(async () => {
  s = await utworzStanowisko();
  ekspert = await s.kontoIskt(['ekspert']);
  zatwierdzajacy = await s.kontoIskt(['zatwierdzajacy']);
  administrator = await s.kontoIskt(['administrator']);
  await s.sql(`insert into redacta.regulacje (id, nazwa, numer, zrodlo)
    values ('00000000-0000-4000-8000-0000000000d0', 'Ustawa przykładowa', '1', 'https://prawo.example')`);
  await s.sql(`insert into redacta.przepisy (id, regulacja_id, oznaczenie, tresc, od)
    values ('${PRZEPIS}', '00000000-0000-4000-8000-0000000000d0', 'art. 1', 'Treść', '2018-05-25')`);
}, CZAS_STARTU);
afterAll(() => s?.zamknij());
beforeEach(async () => {
  log.length = 0;
  for (const m of ['log', 'error'] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void log.push(a.map(String).join(' ')));
  }
  await s.sql('truncate redacta.sprawdzenia, redacta.uzycia_demo cascade');
  await s.sql("set session_replication_role = 'replica'");
  for (const t of ['wyniki_testow', 'umowy_testowe', 'wersje_list']) await s.sql(`delete from redacta.${t}`);
  await s.sql(`delete from redacta.listy where id <> '${LISTA}'`);
  await s.sql("set session_replication_role = 'origin'");
  await licencja([LISTA]);
});

/** Licencja organizacji A; `koniec` w dniach od dziś. */
const licencja = (listy: string[], koniec = 335) =>
  s.sql(
    `update redacta.licencje set listy = array(select jsonb_array_elements_text($2::text::jsonb)), wazna_od = current_date - 400,
       wazna_do = current_date + $3::int where organizacja_id = $1`,
    [ORGANIZACJA_A, JSON.stringify(listy), koniec],
  );
const wydaj = (lista: string, numer: string, tresc: TrescListy, godzinTemu = 5) =>
  s.sql(
    `insert into redacta.wersje_list (lista_id, numer, stan, tresc, obowiazuje_od)
     values ($1, $2, 'opublikowana', $3::text::jsonb, now() - make_interval(hours => $4))`,
    [lista, numer, JSON.stringify(tresc), godzinTemu],
  );
/** Obie listy opublikowane. */
async function obieListy() {
  await s.sql(`insert into redacta.listy (id, nazwa, rodzaj) values ('${OGOLNA}', 'Przegląd testowy', 'ogolna')`);
  await wydaj(OGOLNA, '1.0', ogolna((t) => (t.punkty[0]!.wzor = 'Tajny wzór przeglądu')));
  await wydaj(LISTA, '1.0', szczegolowa((t) => Object.assign(t, { rozpoznanie: ROZPOZNANIE, zastepuje: ['przyklad-czas'] })));
}

async function wywolaj<W = Record<string, unknown>>(kto: Partial<Osoba>, metoda: string, sciezka: string, tresc?: unknown) {
  const o = await s.wyslij(metoda, sciezka, {
    ...(kto.token ? { token: kto.token } : {}), ...(kto.urzadzenie ? { urzadzenie: kto.urzadzenie } : {}), tresc,
  });
  const tekst = await o.text();
  return { status: o.status, tekst, dane: JSON.parse(tekst) as W };
}
const odmowa = (status: number, kod: string, reszta: object = {}) => ({ status, dane: { kod, ...reszta } });

describe('redakcja przeglądu ogólnego', () => {
  const api = <W = Record<string, unknown>>(metoda: string, sciezka: string, tresc?: unknown, kto = ekspert) =>
    wywolaj<W>(kto, metoda, `/api/redakcja${sciezka}`, tresc);
  const zaloz = async (nazwa: string, rodzaj?: string) => {
    const o = await api<{ lista: string }>('POST', '/listy', { nazwa, ...(rodzaj ? { rodzaj } : {}) });
    expect(o.status, o.tekst).toBe(201);
    return o.dane.lista;
  };
  const wersja = async (lista: string) => (await api<WersjaListy>('GET', `/listy/${lista}/wersje/1.0`)).dane;
  const zapisz = async (lista: string, tresc: TrescListy) =>
    api('PUT', `/listy/${lista}/wersje/1.0`, { rewizja: (await wersja(lista)).rewizja, powod: 'Zmiana przykładowa', tresc });
  const dokument = (lista: string, zmiany: object = {}) =>
    api<{ id: string; kod: string }>('POST', '/umowy-testowe', { ...kompletna, lista, operacja: randomUUID(), ...zmiany });
  const testuj = async (lista: string) => {
    for (const { id } of (await wersja(lista)).dokumenty) {
      expect((await api('POST', `/listy/${lista}/wersje/1.0/testy`, { umowa: id })).status).toBe(200);
    }
    return (await wersja(lista)).ocena;
  };
  const publikuj = async (lista: string) =>
    api('POST', `/listy/${lista}/wersje/1.0/publikacja`, {
      rewizja: (await wersja(lista)).rewizja, od: null, uzasadnienie: null,
    }, zatwierdzajacy);

  it('W-19/K2: drugi przegląd dostaje przeglad_istnieje z API i z bazy, a pierwszy jest pierwszy na liście', async () => {
    await zaloz('Aaa lista');
    const id = await zaloz('Przegląd testowy', 'ogolna');
    expect(id).toBe(OGOLNA);
    log.length = 0;
    expect(await api('POST', '/listy', { nazwa: 'Drugi przegląd', rodzaj: 'ogolna' })).toMatchObject(odmowa(409, 'przeglad_istnieje'));
    expect(log.join()).toMatch(/"zdarzenie":"lista.odmowa".*"powod":"przeglad_istnieje"/);
    await expect(s.sql("insert into redacta.listy (id, nazwa, rodzaj) values ('drugi', 'Drugi', 'ogolna')")).rejects.toThrow(
      'listy_jedna_ogolna',
    );
    await expect(s.sql(`update redacta.listy set rodzaj = 'szczegolowa' where id = '${OGOLNA}'`)).rejects.toThrow('staly_rodzaj');
    expect(await api('POST', '/listy', { nazwa: 'Inna', rodzaj: 'nieznany' })).toMatchObject(odmowa(422, 'niepoprawne_dane'));
    const listy = (await api<{ id: string; rodzaj: string }[]>('GET', '/listy')).dane;
    expect(listy.map((l) => [l.id, l.rodzaj]).slice(0, 2)).toEqual([[OGOLNA, 'ogolna'], ['aaa_lista', 'szczegolowa']]);
    expect((await wersja(OGOLNA)).lista).toMatchObject({ rodzaj: 'ogolna' });
  });

  it('W-19/K1: punkt krytyczny i pola drugiego rodzaju listy dostają odmowę z miejscem, a baza odrzuca wagę sama', async () => {
    const id = await zaloz('Przegląd testowy', 'ogolna');
    const krytyczny = ogolna((t) => (t.punkty[1]!.waga = 'krytyczny'));
    expect(await zapisz(id, krytyczny)).toMatchObject(odmowa(422, 'niepelny_punkt', { szczegoly: 'punkty[1].waga' }));
    expect(await zapisz(id, ogolna((t) => (t.rozpoznanie = ROZPOZNANIE)))).toMatchObject(
      odmowa(422, 'niepelny_punkt', { szczegoly: 'rozpoznanie' }),
    );
    for (const sql of [
      `update redacta.wersje_list set tresc = $2::text::jsonb where lista_id = $1`,
      `insert into redacta.wersje_list (lista_id, numer, stan, obowiazuje_od, tresc) values ($1, '9.0', 'opublikowana', now(), $2::text::jsonb)`,
    ]) {
      await expect(s.sql(sql, [id, JSON.stringify(krytyczny)])).rejects.toThrow('niepelny_punkt');
    }
    expect((await zapisz(id, ogolna())).status).toBe(200);
    const inna = await zaloz('Lista zwykła');
    expect(await zapisz(inna, ogolna())).toMatchObject(odmowa(422, 'niepelny_punkt'));
  });

  it('W-19/K11: testy przeglądu porównują pokazany i ukryty, a nie to, czy fraza jest w tekście', async () => {
    const id = await zaloz('Przegląd testowy', 'ogolna');
    expect((await zapisz(id, ogolna())).status).toBe(200);
    // Sygnał „przetwarzanie” i „dane” są spełnione; opiekun księgi jest podany, a czasu jej trzymania brakuje.
    const tekst = 'Regulamin klubu\nKsięga zawodników leży w biurze. Spis drużyny prowadzi opiekun księgi.\nKarta zawodnika ma numer koszulki.';
    const oczekiwane = {
      'przyklad-opiekun': 'ukryty', 'przyklad-czas': 'pokazany', 'przyklad-koszulka': 'pokazany', 'przyklad-robot': 'ukryty',
      'przyklad-brudnopis': 'ukryty',
    };
    expect(await dokument(id, { tekst, oczekiwane: { 'przyklad-czas': 'brak' } })).toMatchObject(odmowa(422, 'oczekiwane'));
    expect(await dokument(id, { tekst, oczekiwane, oczekiwany_rodzaj: 'brak' })).toMatchObject(odmowa(422, 'oczekiwane'));
    const { id: umowa } = (await dokument(id, { tekst, oczekiwane })).dane;
    expect(await testuj(id)).toEqual({ dokumenty: 1, sprawdzone: 1, rozne: 0, zaliczone: true });
    expect((await wersja(id)).dokumenty[0]!.wyniki).toEqual(oczekiwane);

    const odczytany = (await api('GET', `/umowy-testowe/${umowa}`)).dane;
    const zmiana = { ...odczytany, oczekiwane: { ...oczekiwane, 'przyklad-czas': 'ukryty' } };
    expect((await api('PUT', `/umowy-testowe/${umowa}`, zmiana)).status).toBe(200);
    expect((await wersja(id)).ocena).toMatchObject({ rozne: 1, zaliczone: false });
    expect(await publikuj(id)).toMatchObject(odmowa(409, 'brak_testow'));
    await api('PUT', `/umowy-testowe/${umowa}`, { ...zmiana, rewizja: 2, oczekiwane });
    expect((await publikuj(id)).status).toBe(200);
  });

  it('test pustego szkicu przeglądu nie jest awarią', async () => {
    const id = await zaloz('Przegląd testowy', 'ogolna');
    await dokument(id, { oczekiwane: { 'przyklad-czas': 'ukryty' } });
    expect(await testuj(id)).toMatchObject({ sprawdzone: 1, zaliczone: false });
  });

  it('W-19/K10: pusty i inny rodzaj blokują publikację, a po uzupełnieniu i po zmianie fraz trzeba powtórzyć testy', async () => {
    const id = await zaloz('Lista z frazami');
    const zFrazami = (tytul: string) => szczegolowa((t) => (t.rozpoznanie = { tytul: [tytul], tresc: [] }));
    expect((await zapisz(id, zFrazami('umowa powierzenia'))).status).toBe(200);
    const { id: umowa } = (await dokument(id)).dane;
    expect(await testuj(id)).toMatchObject({ sprawdzone: 1, rozne: 0, bez_rodzaju: 1, inny_rodzaj: 0, zaliczone: false });
    expect(await publikuj(id)).toMatchObject(odmowa(409, 'brak_testow'));
    expect(log.join()).toMatch(/"zdarzenie":"lista.publikacja_odmowa"/);

    const ustawRodzaj = async (oczekiwany_rodzaj: string | null) => {
      const u = (await api('GET', `/umowy-testowe/${umowa}`)).dane;
      expect((await api('PUT', `/umowy-testowe/${umowa}`, { ...u, oczekiwany_rodzaj })).status).toBe(200);
    };
    await ustawRodzaj('brak');
    expect((await wersja(id)).ocena, 'uzupełnienie wymaga nowych testów').toMatchObject({ sprawdzone: 0, zaliczone: false });
    expect(await testuj(id)).toMatchObject({ bez_rodzaju: 0, inny_rodzaj: 1, zaliczone: false });
    expect((await wersja(id)).dokumenty[0]).toMatchObject({ oczekiwany_rodzaj: 'brak', rozpoznany_rodzaj: 'pewna' });
    expect(await publikuj(id)).toMatchObject(odmowa(409, 'brak_testow'));

    await ustawRodzaj('pewna');
    expect(await publikuj(id)).toMatchObject(odmowa(409, 'brak_testow'));
    expect(await testuj(id)).toMatchObject({ bez_rodzaju: 0, inny_rodzaj: 0, zaliczone: true });
    await zapisz(id, zFrazami('umowa powierzenia (dokument'));
    expect(await publikuj(id), 'po zmianie fraz').toMatchObject(odmowa(409, 'brak_testow'));
    await zapisz(id, zFrazami('umowa powierzenia'));
    await testuj(id);
    expect((await publikuj(id)).status).toBe(200);
  });

  it('W-19/R6: dokument z samym rodzajem sprawdza tylko rozpoznanie, a formularz bez pola nie kasuje rodzaju', async () => {
    const id = await zaloz('Lista z frazami');
    await zapisz(id, szczegolowa((t) => (t.rozpoznanie = ROZPOZNANIE)));
    expect(await dokument(id, { oczekiwane: {} })).toMatchObject(odmowa(422, 'oczekiwane'));
    const sam = (await dokument(id, { tekst: 'Zamówienie krzeseł', oczekiwane: {}, oczekiwany_rodzaj: 'brak' })).dane.id;
    expect(await testuj(id), 'bez dokumentu z wynikami punktów').toMatchObject({ sprawdzone: 1, rozne: 0, zaliczone: false });
    const { id: pelny } = (await dokument(id, { oczekiwany_rodzaj: 'pewna' })).dane;
    expect(await testuj(id)).toMatchObject({ dokumenty: 2, sprawdzone: 2, rozne: 0, zaliczone: true });
    expect((await api('GET', `/umowy-testowe/${sam}`)).dane).toMatchObject({ oczekiwane: {}, oczekiwany_rodzaj: 'brak' });
    expect((await api('PUT', `/umowy-testowe/${pelny}`, { ...kompletna, rewizja: 1 })).status).toBe(200);
    expect((await api('GET', `/umowy-testowe/${pelny}`)).dane.oczekiwany_rodzaj).toBe('pewna');
  });

  it('zastąpiony punkt musi być w najnowszej wersji przeglądu, także w szkicu', async () => {
    const id = await zaloz('Lista z zastąpionymi');
    const zZastapionymi = (...zastepuje: string[]) => szczegolowa((t) => (t.zastepuje = zastepuje));
    const brak = odmowa(422, 'zastapiony_punkt');
    expect(await zapisz(id, zZastapionymi('przyklad-czas')), 'nie ma przeglądu').toMatchObject(brak);
    await s.sql(`insert into redacta.listy (id, nazwa, rodzaj) values ('${OGOLNA}', 'Przegląd testowy', 'ogolna')`);
    await wydaj(OGOLNA, '1.9', ogolna());
    expect((await zapisz(id, zZastapionymi('przyklad-czas', 'przyklad-robot'))).status).toBe(200);
    expect(await zapisz(id, zZastapionymi('przyklad-czas', 'nie-ma'))).toMatchObject(brak);
    await s.sql(`insert into redacta.wersje_list (lista_id, numer, tresc) values ($1, '1.10', $2::text::jsonb)`, [
      OGOLNA, JSON.stringify(ogolna((t) => t.punkty.splice(1, 1))),
    ]);
    expect(await zapisz(id, zZastapionymi('przyklad-czas')), 'szkic już go nie ma').toMatchObject(brak);
  });

  it('nowe trasy zmian odmawiają zatwierdzającemu', async () => {
    const o = await api('POST', '/listy', { nazwa: 'Przegląd testowy', rodzaj: 'ogolna' }, zatwierdzajacy);
    expect(o).toMatchObject(odmowa(403, 'brak_roli'));
  });
});

describe('reguły dla panelu w Wordzie', () => {
  const listy2 = async (kto: Osoba) => {
    const o = await wywolaj<PaczkaListWersji2>(kto, 'GET', SCIEZKA_LIST_WERSJI_2);
    expect(o.status, o.tekst).toBe(200);
    expect(czyPaczkaListWersji2(o.dane), o.tekst).toBe(true);
    return o;
  };

  it('W-19/K5: wersja=2 ma rodzaj, sygnały, frazy i zastąpione punkty, a nie ma warunków, wzorów ani przepisów', async () => {
    await obieListy();
    const { dane, tekst } = await listy2(await s.zalogowany());
    expect(dane.listy.map((l) => [l.id, l.rodzaj, l.wersja])).toEqual([[OGOLNA, 'ogolna', '1.0'], [LISTA, 'szczegolowa', '1.0']]);
    expect(dane.listy[0]!.reguly).toMatchObject({ rodzaj: 'ogolna', sygnaly: ogolnaPrzykladowa.sygnaly });
    expect(dane.listy[0]!.reguly!.punkty[0]).toMatchObject({ rodzaj: 'informacja', sygnal: 'przetwarzanie' });
    expect(dane.listy[1]!.reguly).toMatchObject({ rozpoznanie: ROZPOZNANIE, zastepuje: ['przyklad-czas'] });
    expect(tekst).not.toMatch(/"(warunek|wzor|przepisy)"|Tajny wzór|Przykładowy warunek/);
    expect(tekst).not.toContain(PRZEPIS);
  });

  it('W-19/K7: bez parametru zostaje stary kształt i tylko lista szczegółowa', async () => {
    await obieListy();
    const o = await wywolaj<{ listy: { id: string }[] }>(await s.zalogowany(), 'GET', SCIEZKA_LIST);
    expect(czyPaczkaList(o.dane)).toBe(true);
    expect(o.dane.listy.map((l) => l.id)).toEqual([LISTA]);
    expect(o.tekst).not.toMatch(/"(rodzaj|sygnaly|rozpoznanie|zastepuje)"|przyklad-/);
  });

  it('W-19/K6: licencja bez list daje przegląd, a w wyborze list licencji go nie ma i nie da się go dodać', async () => {
    const adres = `/api/admin/organizacje/${ORGANIZACJA_A}`;
    const zapis = async (listy: string[]) => {
      const { licencja: l } = (await wywolaj<{ licencja: object }>(administrator, 'GET', adres)).dane;
      return wywolaj(administrator, 'PUT', `${adres}/licencja`, { ...l, umowa_data: '2026-01-01', listy });
    };
    expect(await zapis([]), 'bez opublikowanego przeglądu licencja nic by nie dała').toMatchObject(odmowa(422, 'listy'));
    await obieListy();
    expect((await zapis([])).status).toBe(200);
    expect((await listy2(await s.zalogowany())).dane.listy.map((l) => l.id)).toEqual([OGOLNA]);
    expect((await wywolaj(administrator, 'GET', '/api/admin/listy')).dane).toEqual([{ id: LISTA, nazwa: 'Umowa powierzenia' }]);
    expect(await zapis([OGOLNA])).toMatchObject(odmowa(422, 'listy'));
    await expect(licencja([OGOLNA])).rejects.toThrow('listy');
  });

  it('W-19/K6: po wygaśnięciu reguły wychodzą, a zapis i wzór nie; bez dostępu nie wychodzi nic', async () => {
    await obieListy();
    const k = await s.zalogowany();
    const wzor = () => wywolaj(k, 'GET', sciezkaWzoru('przyklad-opiekun', OGOLNA, '1.0'));
    expect((await wzor()).dane).toEqual({ wzor: 'Tajny wzór przeglądu' });
    await licencja([LISTA], -15);
    expect((await listy2(k)).dane.listy.map((l) => l.id)).toEqual([OGOLNA, LISTA]);
    expect(await wzor()).toMatchObject(odmowa(403, 'licencja_wygasla'));
    expect(await wywolaj(k, 'GET', SCIEZKA_SPRAWDZEN_WERSJI_2)).toMatchObject(odmowa(403, 'licencja_wygasla'));
    expect(await wywolaj(k, 'POST', SCIEZKA_SPRAWDZEN, zapisOgolny(randomUUID()))).toMatchObject(odmowa(403, 'licencja_wygasla'));

    await s.sql("update redacta.osoby set stan = 'cofnieta' where user_id = $1", [k.id]);
    for (const kto of [k, await s.zalogowany({ jednostka: null })]) {
      const o = await wywolaj(kto, 'GET', SCIEZKA_LIST_WERSJI_2);
      expect(o).toMatchObject(odmowa(403, 'brak_dostepu'));
      expect(o.tekst).not.toContain('przyklad-');
    }
  });

  it('wycofany przegląd zostaje bez reguł, a lista szczegółowa działa', async () => {
    await obieListy();
    await s.sql(`update redacta.wersje_list set stan = 'wycofana' where lista_id = '${OGOLNA}'`);
    const { dane } = await listy2(await s.zalogowany());
    expect(dane.listy.map((l) => [l.id, l.wersja])).toEqual([[OGOLNA, null], [LISTA, '1.0']]);
  });
});

const zapisOgolny = (grupa?: string, zmiany: Partial<NoweSprawdzenieWersji2> = {}): NoweSprawdzenieWersji2 => ({
  id: randomUUID(), ...(grupa ? { grupa } : {}), lista: OGOLNA, wersja: '1.0', zakres: 'dokument', skrot: 'a'.repeat(64),
  wyniki: { 'przyklad-opiekun': 'brak' }, ...zmiany,
});
const zapisSzczegolowy = (grupa?: string, zmiany: Partial<NoweSprawdzenieWersji2> = {}) =>
  zapisOgolny(grupa, { lista: LISTA, wyniki: { audyt: 'brak' }, ...zmiany });

describe('jedno sprawdzenie z dwiema listami (ADR-012)', () => {
  beforeEach(obieListy);
  const zapisz = (kto: Osoba, tresc: unknown) => wywolaj(kto, 'POST', SCIEZKA_SPRAWDZEN, tresc);
  const historia = async (kto: Osoba) => {
    const { dane, tekst } = await wywolaj<SprawdzenieZHistoriiWersji2[]>(kto, 'GET', SCIEZKA_SPRAWDZEN_WERSJI_2);
    expect(czyHistoriaWersji2(dane), tekst).toBe(true);
    return dane;
  };
  const konto = async (kto: Osoba) => (await wywolaj<KontoPanelu>(kto, 'GET', SCIEZKI_KONTA.panel)).dane;
  const uzyta = odmowa(409, 'operacja_uzyta');
  async function zDemo() {
    const k = await s.zalogowany({ jednostka: null });
    await s.sql("insert into redacta.konta (user_id, imie_nazwisko) values ($1, 'Maria Przykładna')", [k.id]);
    const o = await utworzApi({ ...s.zaleznosci, kluczHmac: 'a1'.repeat(32) }).request(SCIEZKI_DOSTEPU.demo, {
      method: 'POST',
      headers: { authorization: `Bearer ${k.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ zgody: ZGODY_DEMO }),
    });
    expect(o.status).toBe(200);
    return k;
  }

  it('dwa zapisy, także równoczesne i ponowione, liczą się na koncie raz, a historia ma obie części', async () => {
    const k = await s.zalogowany();
    const grupa = randomUUID();
    const [a, b] = [zapisOgolny(grupa), zapisSzczegolowy(grupa)];
    for (const o of await Promise.all([zapisz(k, a), zapisz(k, b), zapisz(k, a), zapisz(k, b)])) expect(o.status, o.tekst).toBe(200);
    expect((await konto(k)).sprawdzenia).toBe(1);
    const wpisy = await historia(k);
    expect(wpisy.map((w) => [w.id, w.grupa]).sort()).toEqual([[a.id, grupa], [b.id, grupa]].sort());
    expect((await zapisz(k, zapisSzczegolowy())).status).toBe(200);
    expect((await konto(k)).sprawdzenia, 'zapis bez grupy to osobne sprawdzenie').toBe(2);
    const stara = await wywolaj<{ lista: string }[]>(k, 'GET', SCIEZKA_SPRAWDZEN);
    expect(czyHistoria(stara.dane)).toBe(true);
    expect(stara.dane.map((w) => w.lista)).toEqual([LISTA, LISTA]);
    expect(log.join()).toMatch(new RegExp(`"zdarzenie":"sprawdzenie.zapis".*"obiekt":"${OGOLNA}"`));
  });

  it('demo: start grupy i oba zapisy to jedno użycie, a równoczesne zapisy bez startu też', async () => {
    const k = await zDemo();
    const uzycia = async () => (await konto(k)).dostep.demo!.wykorzystane;
    const grupa = randomUUID();
    expect((await wywolaj(k, 'POST', SCIEZKA_STARTU, { id: grupa, lista: OGOLNA })).dane).toEqual({ demo: { wykorzystane: 1, limit: 5 } });
    await zapisz(k, zapisOgolny(grupa));
    await zapisz(k, zapisSzczegolowy(grupa));
    expect(await uzycia()).toBe(1);
    const druga = randomUUID();
    const oba = await Promise.all([zapisz(k, zapisOgolny(druga)), zapisz(k, zapisSzczegolowy(druga))]);
    expect(oba.map((o) => o.status)).toEqual([200, 200]);
    expect(await uzycia()).toBe(2);
    expect((await konto(k)).dostep.listy, 'przegląd nie jest listą dostępu').toEqual([LISTA]);
  });

  it('demo: id zapisu bez grupy nie wraca jako grupa, a grupa jako id zapisu, także po wyczerpaniu limitu', async () => {
    const k = await zDemo();
    const [bezGrupy, grupa] = [zapisSzczegolowy(), randomUUID()];
    expect((await zapisz(k, bezGrupy)).status).toBe(200);
    expect((await zapisz(k, zapisOgolny(grupa))).status).toBe(200);
    const sprawdz = async (uzycia: number) => {
      expect(await zapisz(k, zapisOgolny(bezGrupy.id)), 'zapis bez grupy, potem grupa').toMatchObject(uzyta);
      expect(await zapisz(k, zapisSzczegolowy(undefined, { id: grupa })), 'grupa, potem zapis bez grupy').toMatchObject(uzyta);
      const { dostep, sprawdzenia } = await konto(k);
      expect([dostep.demo!.wykorzystane, sprawdzenia]).toEqual([uzycia, uzycia]);
    };
    await sprawdz(2);
    for (let i = 0; i < 3; i += 1) expect((await zapisz(k, zapisSzczegolowy())).status).toBe(200);
    await sprawdz(5);
    expect((await zapisz(k, bezGrupy)).status, 'zwykłe ponowienie').toBe(200);
  });

  it('cudza grupa, druga lista tego samego rodzaju, inna jednostka i inna treść dostają odmowę', async () => {
    const k = await s.zalogowany();
    const grupa = randomUUID();
    const pierwszy = zapisOgolny(grupa);
    await zapisz(k, pierwszy);
    expect(await zapisz(await s.zalogowany(), zapisSzczegolowy(grupa)), 'cudza grupa').toMatchObject(uzyta);
    expect(await zapisz(k, zapisOgolny(grupa)), 'drugi przegląd').toMatchObject(uzyta);
    for (const zmiana of [{ grupa: randomUUID() }, { skrot: 'b'.repeat(64) }, { wyniki: { 'przyklad-opiekun': 'jest' } }]) {
      expect(await zapisz(k, { ...pierwszy, ...zmiana }), JSON.stringify(zmiana)).toMatchObject(uzyta);
    }
    expect(await zapisz(k, { ...zapisSzczegolowy(grupa), rodzaj: 'pewna' }), 'nieznane pole').toMatchObject(odmowa(422, 'niepoprawne_dane'));
    await s.sql('update redacta.jednostki set stanowiska = 1000 where id = $1', [JEDNOSTKA_A2]);
    await s.sql('update redacta.osoby set jednostka_id = $2 where user_id = $1', [k.id, JEDNOSTKA_A2]);
    expect(await zapisz(k, zapisSzczegolowy(grupa)), 'inna jednostka').toMatchObject(uzyta);
    expect(await zapisz(k, pierwszy), 'ponowienie z innej jednostki').toMatchObject(uzyta);
    expect(await s.sql('select jednostka_id from redacta.sprawdzenia')).toEqual([{ jednostka_id: JEDNOSTKA_A }]);
  });

  it('decyzja zmieniająca tekst aktualizuje skrót całej grupy, a spóźniona część dostaje nowszy', async () => {
    const k = await s.zalogowany();
    const [grupa, spozniona] = [randomUUID(), randomUUID()];
    const [a, b, c] = [zapisOgolny(grupa), zapisSzczegolowy(grupa), zapisSzczegolowy(spozniona)];
    for (const z of [a, b, c, zapisSzczegolowy()]) await zapisz(k, z);
    const zdecyduj = (id: string, skrot: string) =>
      wywolaj(k, 'PUT', sciezkaDecyzji(id, 'audyt'), { numer: 1, decyzja: 'wstawiono', skrot });
    expect((await zdecyduj(b.id, 'b'.repeat(64))).status).toBe(200);
    const skroty = async (g: string | null) => (await historia(k)).filter((w) => (w.grupa ?? null) === g).map((w) => w.skrot[0]);
    expect(await skroty(grupa)).toEqual(['b', 'b']);
    expect([await skroty(spozniona), await skroty(null)]).toEqual([['a'], ['a']]);

    await zdecyduj(c.id, 'c'.repeat(64));
    expect((await zapisz(k, zapisOgolny(spozniona))).status).toBe(200);
    expect(await skroty(spozniona)).toEqual(['c', 'c']);
    expect((await zapisz(k, c)).status, 'ponowienie po zmianie tekstu').toBe(200);
    expect(await skroty(spozniona)).toEqual(['c', 'c']);
  });

  it('historia wersji 2 ma 50 ostatnich sprawdzeń, także gdy każde ma dwie listy', async () => {
    const k = await s.zalogowany();
    await s.sql(
      `insert into redacta.sprawdzenia (osoba_id, id, grupa_id, organizacja_id, jednostka_id, wersja_id, zakres, dokument_skrot, kiedy)
       select o.id, gen_random_uuid(), case when n > 1 then md5('g' || n)::uuid end, o.organizacja_id, o.jednostka_id, w.id, 'dokument',
         repeat('a', 64), now() - n * interval '1 minute'
       from redacta.osoby o cross join generate_series(1, 60) as n cross join redacta.wersje_list w where o.user_id = $1`,
      [k.id],
    );
    await s.sql(`insert into redacta.wyniki_sprawdzen select s.osoba_id, s.id, w.tresc #>> '{punkty,0,id}', 'brak'
      from redacta.sprawdzenia s join redacta.wersje_list w on w.id = s.wersja_id`);
    const wpisy = await historia(k);
    // Dwa wiersze bez grupy to dwa sprawdzenia, więc grup mieści się 48.
    expect(wpisy.filter((w) => !w.grupa)).toHaveLength(2);
    expect(new Set(wpisy.flatMap((w) => w.grupa ?? [])).size).toBe(48);
    expect(wpisy).toHaveLength(98);
    expect((await wywolaj<unknown[]>(k, 'GET', SCIEZKA_SPRAWDZEN)).dane).toHaveLength(50);
  });

  it('nowa wersja przeglądu jest w zmianach list na koncie', async () => {
    const k = await s.zalogowany();
    await zapisz(k, zapisOgolny(randomUUID()));
    expect((await konto(k)).zmiany).toEqual([]);
    await wydaj(OGOLNA, '1.1', ogolna((t) => {
      t.punkty[0]!.wzor = 'Tajny wzór przeglądu';
      t.punkty[1]!.pytanie = 'Czy dokument podaje liczbę sezonów?';
    }), 1);
    expect((await konto(k)).zmiany).toEqual([{ lista: OGOLNA, nazwa: 'Przegląd testowy', wersja: '1.0', punkty: 1 }]);
  });
});
