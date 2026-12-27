import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import listaPrzykladowa from '../../../../packages/silnik/dane/lista-przykladowa.json';
import kompletna from '../../../../packages/silnik/dane/umowa-przykladowa-1-kompletna.json';
import dwaBraki from '../../../../packages/silnik/dane/umowa-przykladowa-2-dwa-braki.json';
import type {
  ListaKontrolna, Regulacja, TrescListy, UmowaTestowaSzczegoly, WersjaListy,
} from '../../../../packages/kontrakt/src/index.ts';
import { CZAS_STARTU, utworzStanowisko, type Stanowisko } from '../testy/stanowisko.ts';

type Konto = Awaited<ReturnType<Stanowisko['kontoIskt']>>;
let s: Stanowisko;
let ekspert: Konto;
let zatwierdzajacy: Konto;
let obie: Konto;
let administrator: Konto;
let regulacja: string;
let przepis: string;
const log: string[] = [];

async function wywolaj(metoda: string, sciezka: string, tresc?: unknown, kto: { token?: string } = ekspert) {
  const o = await s.wyslij(metoda, sciezka.startsWith('/api') ? sciezka : `/api/redakcja${sciezka}`, {
    tresc, ...(kto.token ? { token: kto.token } : {}),
  });
  return { status: o.status, tresc: (await o.json()) as Record<string, unknown> };
}
async function utworz(sciezka: string, tresc: unknown, kto = ekspert) {
  const o = await wywolaj('POST', sciezka, tresc, kto);
  expect(o, JSON.stringify(o)).toMatchObject({ status: 201 });
  return o.tresc as Record<string, string>;
}

beforeAll(async () => {
  s = await utworzStanowisko();
  ekspert = await s.kontoIskt(['ekspert']);
  zatwierdzajacy = await s.kontoIskt(['zatwierdzajacy']);
  obie = await s.kontoIskt(['ekspert', 'zatwierdzajacy']);
  administrator = await s.kontoIskt(['administrator']);
  regulacja = (await utworz('/regulacje', { nazwa: 'Ustawa przykładowa', numer: 'Dz.U. 2026 poz. 1', zrodlo: 'https://prawo.example/1' })).id!;
  przepis = (await utworz(`/regulacje/${regulacja}/przepisy`, { oznaczenie: 'art. 28 ust. 3', tresc: 'Treść przykładowa.', od: '2018-05-25' })).id!;
}, CZAS_STARTU);
afterAll(() => s?.zamknij());
beforeEach(() => {
  log.length = 0;
  for (const m of ['log', 'error'] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void log.push(a.map(String).join(' ')));
  }
});

const tresc = (zmiana: (t: TrescListy) => void = () => {}): TrescListy => {
  const t = structuredClone(listaPrzykladowa) as TrescListy;
  for (const p of t.punkty) p.przepisy = [przepis];
  zmiana(t);
  return t;
};
const adres = (lista: string, numer = '1.0') => `/listy/${lista}/wersje/${numer}`;
const wersja = async (lista: string, numer = '1.0') =>
  (await wywolaj('GET', adres(lista, numer))).tresc as unknown as WersjaListy;
const zapisz = async (lista: string, zmiana?: (t: TrescListy) => void, { numer = '1.0', kto = ekspert } = {}) => {
  const { rewizja } = await wersja(lista, numer);
  const o = await wywolaj('PUT', adres(lista, numer), { rewizja, powod: 'Zmiana przykładowa', tresc: tresc(zmiana) }, kto);
  expect(o, JSON.stringify(o)).toMatchObject({ status: 200 });
};
const testuj = async (lista: string, numer = '1.0', kto = ekspert) => {
  for (const { id } of (await wersja(lista, numer)).dokumenty) {
    expect((await wywolaj('POST', `${adres(lista, numer)}/testy`, { umowa: id }, kto)).status).toBe(200);
  }
  return (await wersja(lista, numer)).ocena;
};
const publikuj = async (lista: string, { numer = '1.0', kto = zatwierdzajacy, ...reszta }: {
  numer?: string; kto?: Konto; od?: string | null; uzasadnienie?: string | null;
} = {}) => {
  const { rewizja } = await wersja(lista, numer);
  return wywolaj('POST', `${adres(lista, numer)}/publikacja`, { rewizja, od: null, uzasadnienie: null, ...reszta }, kto);
};
const dzien = (dni: number) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date(Date.now() + dni * 86_400_000));

let numerListy = 0;
/** Nowa lista z zapisaną treścią i jedną umową testową. */
async function lista({ kto = ekspert, umowa = kompletna as object } = {}) {
  numerListy += 1;
  const { lista } = await utworz('/listy', { nazwa: `Lista ${numerListy}` }, kto);
  await zapisz(lista!, undefined, { kto });
  await utworz('/umowy-testowe', { ...umowa, lista }, kto);
  return lista!;
}
/** Lista gotowa do publikacji. */
async function sprawdzona(kto = ekspert) {
  const l = await lista({ kto });
  expect(await testuj(l, '1.0', kto)).toEqual({ dokumenty: 1, sprawdzone: 1, rozne: 0, zaliczone: true });
  return l;
}

describe('dostęp', () => {
  it.each([
    ['GET', '/listy'], ['POST', '/listy'], ['GET', '/regulacje'], ['GET', '/umowy-testowe'],
    ['POST', '/listy/umowa_powierzenia/wersje/1.0/publikacja'],
  ])('%s %s: 401 bez sesji, 403 bez kodu i dla administratora', async (metoda, sciezka) => {
    expect((await wywolaj(metoda, sciezka, undefined, {})).status).toBe(401);
    expect(await wywolaj(metoda, sciezka, undefined, administrator)).toEqual({ status: 403, tresc: { kod: 'brak_roli' } });
    const bezKodu = await s.kontoIskt(['ekspert'], false);
    expect(await wywolaj(metoda, sciezka, undefined, bezKodu)).toEqual({
      status: 403, tresc: { kod: 'brak_drugiego_skladnika' },
    });
    expect(log.join()).toContain('lista.odmowa');
  });

  it('zatwierdzający czyta listy, ale nie zmienia treści ani testów', async () => {
    const l = await lista();
    const { rewizja, dokumenty } = await wersja(l);
    const odmowa = { status: 403, tresc: { kod: 'brak_roli' } };
    expect((await wywolaj('GET', adres(l), undefined, zatwierdzajacy)).status).toBe(200);
    for (const [metoda, sciezka, dane] of [
      ['POST', '/listy', { nazwa: 'Lista obca' }],
      ['PUT', adres(l), { rewizja, powod: 'Zmiana przykładowa', tresc: tresc() }],
      ['POST', `${adres(l)}/testy`, { umowa: dokumenty[0]!.id }],
      ['POST', '/umowy-testowe', { ...kompletna, lista: l }],
      ['POST', '/regulacje', { nazwa: 'Ustawa', numer: '1', zrodlo: 'https://prawo.example/2' }],
    ] as const) {
      expect(await wywolaj(metoda, sciezka, dane, zatwierdzajacy)).toEqual(odmowa);
    }
  });

  it('nieznana lista, wersja i identyfikator dają 404', async () => {
    for (const sciezka of [adres('nie_ma'), adres('umowa_powierzenia', '9.9'), adres('Zła'), adres('umowa_powierzenia', 'x'), '/umowy-testowe/x']) {
      expect((await wywolaj('GET', sciezka)).status).toBe(404);
    }
    expect((await wywolaj('POST', '/listy/nie_ma/szkic')).status).toBe(404);
  });
});

describe('przepisy', () => {
  const regulacje = async () => (await wywolaj('GET', '/regulacje')).tresc as unknown as Regulacja[];

  it('regulacja z wersjami przepisu w czasie: okresy mogą się stykać, a nie nakładać', async () => {
    const { id } = await utworz('/regulacje', { nazwa: 'Rozporządzenie przykładowe', numer: '2016/1', zrodlo: 'https://prawo.example/r' });
    const dodaj = (dane: object) =>
      wywolaj('POST', `/regulacje/${id}/przepisy`, { oznaczenie: 'art. 1', tresc: 'Treść', od: '2026-01-01', do: '2026-06-30', ...dane });
    expect((await dodaj({})).status).toBe(201);
    expect((await dodaj({ od: '2026-07-01', do: null })).status).toBe(201);
    expect((await dodaj({ oznaczenie: 'art. 2' })).status).toBe(201);
    const nachodzi = { status: 422, tresc: { kod: 'daty_nachodza' } };
    expect(await dodaj({ oznaczenie: ' ART. 1 ', od: '2026-06-30', do: '2026-12-31' })).toEqual(nachodzi);
    expect(await dodaj({ od: '2025-01-01', do: null })).toEqual(nachodzi);
    const r = (await regulacje()).find((x) => x.id === id)!;
    expect(r).toMatchObject({ nazwa: 'Rozporządzenie przykładowe', numer: '2016/1', wersja: 1 });
    expect(r.przepisy.map((p) => [p.oznaczenie, p.od, p.do])).toEqual([
      ['art. 1', '2026-01-01', '2026-06-30'], ['art. 1', '2026-07-01', null], ['art. 2', '2026-01-01', '2026-06-30'],
    ]);
  });

  it.each([
    [{ nazwa: ' ' }], [{ numer: null }], [{ zrodlo: 'http://prawo.example' }], [{ zrodlo: 'javascript:alert(1)' }],
  ])('regulacja %j daje 422', async (zmiana) => {
    const dane = { nazwa: 'Ustawa', numer: '1', zrodlo: 'https://prawo.example', ...zmiana };
    expect(await wywolaj('POST', '/regulacje', dane)).toEqual({ status: 422, tresc: { kod: 'regulacja' } });
  });

  it.each([
    [{ oznaczenie: ' ' }, 'przepis'], [{ tresc: '' }, 'przepis'], [{ od: null }, 'przepis'],
    [{ od: '2026-02-30' }, 'daty'], [{ od: '2026-02-02', do: '2026-02-02' }, 'daty'],
  ])('przepis %j daje 422 %s', async (zmiana, kod) => {
    const dane = { oznaczenie: 'art. 99', tresc: 'Treść', od: '2026-01-01', ...zmiana };
    expect(await wywolaj('POST', `/regulacje/${regulacja}/przepisy`, dane)).toEqual({ status: 422, tresc: { kod } });
  });

  it('zmiana regulacji ze starą wersją daje 409', async () => {
    const dane = { nazwa: 'Ustawa przykładowa', numer: 'Dz.U. 2026 poz. 2', zrodlo: 'https://prawo.example/1' };
    const r = (await regulacje()).find((x) => x.id === regulacja)!;
    expect((await wywolaj('PUT', `/regulacje/${regulacja}`, { ...dane, wersja: r.wersja })).status).toBe(200);
    expect(await wywolaj('PUT', `/regulacje/${regulacja}`, { ...dane, wersja: r.wersja })).toEqual({
      status: 409, tresc: { kod: 'konflikt_wersji' },
    });
  });

  it('przepis z opublikowanej listy ma stałą treść, można tylko podać jego koniec', async () => {
    const { id } = await utworz(`/regulacje/${regulacja}/przepisy`, { oznaczenie: 'art. 32', tresc: 'Treść', od: '2020-01-01' });
    const l = await lista();
    await zapisz(l, (t) => (t.punkty[0]!.przepisy = [id!]));
    await testuj(l);
    expect((await publikuj(l)).status).toBe(200);
    const zmien = (dane: object) =>
      wywolaj('PUT', `/przepisy/${id}`, { wersja: 1, oznaczenie: 'art. 32', tresc: 'Treść', od: '2020-01-01', do: null, ...dane });
    expect(await zmien({ tresc: 'Inna treść' })).toEqual({ status: 409, tresc: { kod: 'przepis_uzyty' } });
    expect((await zmien({ do: '2027-01-01' })).status).toBe(200);
  });
});

describe('szkic', () => {
  it('nowa lista ma identyfikator z nazwy i pusty szkic 1.0', async () => {
    expect(await utworz('/listy', { nazwa: 'Źródła i łańcuch dostaw' })).toEqual({ lista: 'zrodla_i_lancuch_dostaw', numer: '1.0' });
    expect(await wersja('zrodla_i_lancuch_dostaw')).toMatchObject({
      lista: { nazwa: 'Źródła i łańcuch dostaw' }, stan: 'szkic', rewizja: 1, poprzednia: null, obowiazujaca: null,
      wlasny: true, wlasne_szkice: true, tresc: { punkty: [] }, dokumenty: [], ocena: { zaliczone: false },
    });
    expect(await wywolaj('POST', '/listy', { nazwa: 'Źródła i łańcuch dostaw' })).toEqual({
      status: 409, tresc: { kod: 'lista_istnieje' },
    });
    expect(await wywolaj('POST', '/listy', { nazwa: ' ' })).toEqual({ status: 422, tresc: { kod: 'nazwa_listy' } });
  });

  it.each([
    ['punkt bez warunku', (t: TrescListy) => (t.punkty[2]!.warunek = ''), 'punkty[2].warunek'],
    ['punkt bez podstawy', (t: TrescListy) => (t.punkty[0]!.podstawa = ' '), 'punkty[0].podstawa'],
    ['lista bez punktów', (t: TrescListy) => (t.punkty = []), 'punkty'],
    ['punkt bez przepisu', (t: TrescListy) => delete t.punkty[1]!.przepisy, undefined],
    ['nieznany przepis', (t: TrescListy) => (t.punkty[1]!.przepisy = ['00000000-0000-4000-8000-00000000ffff']), undefined],
  ])('W-06/K5: %s daje 422 i nic nie zapisuje', async (_opis, zmiana, pole) => {
    const l = await lista();
    const przed = await wersja(l);
    const o = await wywolaj('PUT', adres(l), { rewizja: przed.rewizja, powod: 'Zmiana przykładowa', tresc: tresc(zmiana) });
    expect(o).toEqual({ status: 422, tresc: { kod: 'niepelny_punkt', ...(pole ? { szczegoly: pole } : {}) } });
    expect(await wersja(l)).toEqual(przed);
  });

  it('zapis bez powodu zmiany daje 422, a z powodem trafia do dziennika ze zmienionymi punktami', async () => {
    const l = await lista();
    const { rewizja } = await wersja(l);
    const dane = { rewizja, tresc: tresc((t) => (t.punkty[0]!.pytanie = 'Czy nowe pytanie jest zadane?')) };
    expect(await wywolaj('PUT', adres(l), { ...dane, powod: ' ab ' })).toEqual({ status: 422, tresc: { kod: 'powod_zmiany' } });
    expect((await wywolaj('PUT', adres(l), { ...dane, powod: 'Nowe brzmienie' })).tresc).toEqual({ rewizja: rewizja + 1 });
    expect(log.join()).toContain('lista.szkic');
    const { tresc: dziennik } = await wywolaj('GET', '/api/admin/dziennik', undefined, administrator);
    expect((dziennik.wpisy as object[])[0]).toMatchObject({
      zdarzenie: 'lista.szkic', kto: 'Adam Przykładny', obiekt: expect.stringMatching(/^Lista \d+, wersja 1\.0$/),
      po: { powod: 'Nowe brzmienie', zmienione_punkty: [listaPrzykladowa.punkty[0]!.nazwa] },
    });
  });

  it('drugi zapis tego samego szkicu dostaje konflikt, a pierwszy zostaje', async () => {
    const l = await lista();
    const { rewizja } = await wersja(l);
    const zmiana = (nazwa: string) => ({ rewizja, powod: 'Zmiana przykładowa', tresc: tresc((t) => (t.punkty[0]!.nazwa = nazwa)) });
    expect((await wywolaj('PUT', adres(l), zmiana('Pierwsza zmiana'))).status).toBe(200);
    expect(await wywolaj('PUT', adres(l), zmiana('Druga zmiana'), obie)).toEqual({
      status: 409, tresc: { kod: 'konflikt_wersji' },
    });
    expect((await wersja(l)).tresc.punkty[0]!.nazwa).toBe('Pierwsza zmiana');
  });
});

describe('umowy testowe', () => {
  it('zapis, odczyt i zmiana, a stara rewizja daje 409', async () => {
    const l = await lista();
    const [{ id } = { id: '' }] = (await wersja(l)).dokumenty;
    const u = (await wywolaj('GET', `/umowy-testowe/${id}`)).tresc as unknown as UmowaTestowaSzczegoly;
    expect(u).toEqual({ ...kompletna, id, lista: l, rewizja: 1 });
    expect((await wywolaj('PUT', `/umowy-testowe/${id}`, { ...u, nazwa: 'Umowa przykładowa po zmianie' })).status).toBe(200);
    expect(await wywolaj('PUT', `/umowy-testowe/${id}`, u)).toEqual({ status: 409, tresc: { kod: 'konflikt_wersji' } });
    expect((await wywolaj('GET', '/umowy-testowe')).tresc).toContainEqual({
      id, lista: l, nazwa: 'Umowa przykładowa po zmianie', punkty: listaPrzykladowa.punkty.length,
    });
  });

  it.each([
    [{ fikcyjna: false }, 'fikcyjna'], [{ nazwa: '' }, 'nazwa_umowy'], [{ tekst: '' }, 'tekst_umowy'],
    [{ oczekiwane: {} }, 'oczekiwane'], [{ oczekiwane: { audyt: 'może' } }, 'oczekiwane'], [{ tekst: 'a\0b' }, 'niepoprawne_dane'],
  ])('%j daje 422 %s', async (zmiana, kod) => {
    expect(await wywolaj('POST', '/umowy-testowe', { ...kompletna, lista: 'umowa_powierzenia', ...zmiana })).toEqual({
      status: 422, tresc: { kod },
    });
  });
});

describe('testy i publikacja', () => {
  it('W-06/K1: bez testów publikacja jest odrzucona także przez API, a po udanych działa', async () => {
    const l = await lista();
    expect(await publikuj(l)).toEqual({ status: 409, tresc: { kod: 'brak_testow' } });
    expect(log.join()).toContain('lista.publikacja_odmowa');
    expect((await wersja(l)).stan).toBe('szkic');
    await testuj(l);
    expect((await publikuj(l)).status).toBe(200);
    expect(await wersja(l)).toMatchObject({ stan: 'opublikowana', obowiazujaca: '1.0' });
  });

  it('W-06/K2: zmiana punktu, tekstu umowy albo nowa umowa po testach znów wymaga testów', async () => {
    const l = await sprawdzona();
    await zapisz(l, (t) => t.punkty[0]!.frazy.push('nowa fraza przykładowa'));
    expect((await wersja(l)).dokumenty[0]!.wyniki).toBeNull();
    expect(await publikuj(l)).toEqual({ status: 409, tresc: { kod: 'brak_testow' } });
    expect((await testuj(l)).zaliczone).toBe(true);

    const [{ id } = { id: '' }] = (await wersja(l)).dokumenty;
    const u = (await wywolaj('GET', `/umowy-testowe/${id}`)).tresc as unknown as UmowaTestowaSzczegoly;
    await wywolaj('PUT', `/umowy-testowe/${id}`, { ...u, tekst: `${u.tekst}\nDopisany akapit.` });
    expect(await publikuj(l)).toEqual({ status: 409, tresc: { kod: 'brak_testow' } });
    expect((await testuj(l)).zaliczone).toBe(true);

    await utworz('/umowy-testowe', { ...dwaBraki, lista: l });
    expect((await wersja(l)).ocena).toMatchObject({ dokumenty: 2, sprawdzone: 1, zaliczone: false });
    expect(await publikuj(l)).toEqual({ status: 409, tresc: { kod: 'brak_testow' } });
  });

  it('W-06/R4: jeden zły wynik punktu krytycznego blokuje, a pozostałych może być 10%', async () => {
    const krytyczny = listaPrzykladowa.punkty.find((p) => p.waga === 'krytyczny')!.id;
    const inny = listaPrzykladowa.punkty.find((p) => p.waga !== 'krytyczny')!.id;
    const zle = (id: string) => ({ ...kompletna, oczekiwane: { ...kompletna.oczekiwane, [id]: 'brak' } });
    const zKrytycznym = await lista({ umowa: zle(krytyczny) });
    expect(await testuj(zKrytycznym)).toMatchObject({ rozne: 1, zaliczone: false });

    const pozostale = listaPrzykladowa.punkty.filter((p) => p.waga !== 'krytyczny').length;
    const l = await lista({ umowa: zle(inny) });
    // Jeden błąd na n·pozostale wyników: zaliczone dokładnie od 90%.
    for (let n = 1; n <= Math.ceil(10 / pozostale) + 1; n++) {
      if (n > 1) await utworz('/umowy-testowe', { ...kompletna, nazwa: `Umowa przykładowa ${n}`, lista: l });
      expect((await testuj(l)).zaliczone).toBe((n * pozostale - 1) / (n * pozostale) >= 0.9);
    }
  });

  it('testy pokazują wynik poprzedniej wersji, a przerwane zachowują skończone dokumenty', async () => {
    const l = await sprawdzona();
    await publikuj(l);
    expect(await utworz(`/listy/${l}/szkic`, undefined)).toEqual({ lista: l, numer: '1.1' });
    expect(await wywolaj('POST', `/listy/${l}/szkic`)).toEqual({ status: 409, tresc: { kod: 'szkic_istnieje' } });
    await zapisz(l, (t) => (t.punkty[0]!.frazy = ['fraza której nie ma w umowie']), { numer: '1.1' });
    await utworz('/umowy-testowe', { ...dwaBraki, lista: l });
    const punkt = listaPrzykladowa.punkty[0]!.id;
    const id = (await wersja(l, '1.1')).dokumenty.find((d) => d.nazwa === kompletna.nazwa)!.id;
    await wywolaj('POST', `${adres(l, '1.1')}/testy`, { umowa: id });
    const w = await wersja(l, '1.1');
    expect(w).toMatchObject({ obowiazujaca: '1.0', poprzednia: { numer: '1.0' }, ocena: { dokumenty: 2, sprawdzone: 1 } });
    const dokument = w.dokumenty.find((d) => d.id === id)!;
    expect([dokument.poprzednie![punkt], dokument.wyniki![punkt]]).toEqual(['jest', 'brak']);
  });

  it('W-06/K3: opublikowanej wersji nie zmieni szkic, test ani druga publikacja', async () => {
    const l = await sprawdzona();
    await publikuj(l);
    const w = await wersja(l);
    const niezmienna = { status: 409, tresc: { kod: 'wersja_niezmienna' } };
    expect(await wywolaj('PUT', adres(l), { rewizja: w.rewizja, powod: 'Zmiana przykładowa', tresc: tresc() })).toEqual(niezmienna);
    expect(await wywolaj('POST', `${adres(l)}/testy`, { umowa: w.dokumenty[0]!.id })).toEqual(niezmienna);
    expect(await publikuj(l)).toEqual(niezmienna);
    expect(log.join()).toContain('lista.niezmienna');
    expect(await wersja(l)).toEqual(w);
  });

  it('ekspert bez roli zatwierdzającego nie publikuje ani nie wycofuje', async () => {
    const l = await sprawdzona();
    const odmowa = { status: 403, tresc: { kod: 'brak_roli' } };
    expect(await publikuj(l, { kto: ekspert })).toEqual(odmowa);
    expect(await wywolaj('POST', `${adres(l)}/wycofanie`)).toEqual(odmowa);
  });

  it('W-06/K6: własny szkic wymaga uzasadnienia, a publikacja z nim jest w dzienniku', async () => {
    const l = await sprawdzona(obie);
    expect((await wywolaj('GET', adres(l), undefined, obie)).tresc.wlasny).toBe(true);
    for (const uzasadnienie of [null, '  ', 'abc']) {
      expect(await publikuj(l, { kto: obie, uzasadnienie })).toEqual({ status: 422, tresc: { kod: 'uzasadnienie' } });
    }
    expect((await publikuj(l, { kto: obie, uzasadnienie: 'Druga osoba jest na urlopie' })).status).toBe(200);
    const { tresc: dziennik } = await wywolaj('GET', '/api/admin/dziennik', undefined, administrator);
    expect((dziennik.wpisy as object[])[0]).toMatchObject({
      zdarzenie: 'lista.publikacja', kto: 'Adam Przykładny',
      po: { numer: '1.0', wlasny_szkic: true, uzasadnienie: 'Druga osoba jest na urlopie', obowiazuje_od: dzien(0) },
    });
  });

  it('W-06/K7: po wyłączeniu własnych szkiców autor z uzasadnieniem dostaje odmowę, a inna osoba publikuje', async () => {
    const l = await sprawdzona(obie);
    const ustaw = (wlasne_szkice: unknown, kto = administrator) => wywolaj('PUT', '/api/admin/ustawienia', { wlasne_szkice }, kto);
    expect((await ustaw(false, obie)).status).toBe(403);
    expect((await ustaw('nie')).status).toBe(422);
    expect(await ustaw(false)).toEqual({ status: 200, tresc: { wlasne_szkice: false } });
    try {
      expect((await wywolaj('GET', '/api/admin/ustawienia', undefined, administrator)).tresc).toEqual({ wlasne_szkice: false });
      expect(await publikuj(l, { kto: obie, uzasadnienie: 'Druga osoba jest na urlopie' })).toEqual({
        status: 403, tresc: { kod: 'wlasny_szkic' },
      });
      expect((await publikuj(l)).status).toBe(200);
    } finally {
      await ustaw(true);
    }
  });

  it('publikacja z datą działa od północy w Warszawie, a do tego czasu obowiązuje poprzednia', async () => {
    const l = await sprawdzona();
    await publikuj(l);
    await utworz(`/listy/${l}/szkic`, undefined);
    await zapisz(l, (t) => (t.punkty[0]!.nazwa = 'Zmieniony punkt'), { numer: '1.1' });
    await testuj(l, '1.1');
    expect(await publikuj(l, { numer: '1.1', od: dzien(0) })).toEqual({ status: 422, tresc: { kod: 'data_publikacji' } });
    const o = await publikuj(l, { numer: '1.1', od: dzien(3) });
    const polnoc = new Date(o.tresc.obowiazuje_od as string);
    expect(polnoc.toLocaleString('sv-SE', { timeZone: 'Europe/Warsaw' })).toBe(`${dzien(3)} 00:00:00`);
    const naLiscie = async () => ((await wywolaj('GET', '/listy')).tresc as unknown as ListaKontrolna[]).find((x) => x.id === l)!;
    expect((await naLiscie()).obowiazujaca).toBe('1.0');

    // Następna wersja nie może zacząć działać przed zaplanowaną.
    expect(await utworz(`/listy/${l}/szkic`, undefined)).toMatchObject({ numer: '1.2' });
    await testuj(l, '1.2');
    expect(await publikuj(l, { numer: '1.2' })).toEqual({ status: 409, tresc: { kod: 'zaplanowana_wersja' } });
  });

  it('wycofanie przywraca poprzednią wersję, a wycofanie jedynej zostawia listę bez wersji', async () => {
    const l = await sprawdzona();
    await publikuj(l);
    await utworz(`/listy/${l}/szkic`, undefined);
    await testuj(l, '1.1');
    await publikuj(l, { numer: '1.1' });
    expect(await wersja(l, '1.1')).toMatchObject({ obowiazujaca: '1.1', po_wycofaniu: '1.0' });
    const wycofaj = (numer: string) => wywolaj('POST', `${adres(l, numer)}/wycofanie`, undefined, zatwierdzajacy);
    expect((await wycofaj('1.1')).status).toBe(200);
    expect(await wersja(l, '1.1')).toMatchObject({ stan: 'wycofana', obowiazujaca: '1.0' });
    expect(await wycofaj('1.1')).toEqual({ status: 409, tresc: { kod: 'nie_opublikowana' } });
    expect((await wersja(l)).po_wycofaniu).toBeNull();
    await wycofaj('1.0');
    expect((await wersja(l)).obowiazujaca).toBeNull();
  });
});

describe('listy w licencji', () => {
  it('administrator dostaje nazwy list z bazy bez ich treści', async () => {
    const o = await wywolaj('GET', '/api/admin/listy', undefined, administrator);
    expect(o.tresc).toContainEqual({ id: 'umowa_powierzenia', nazwa: 'Umowa powierzenia' });
    expect((await wywolaj('GET', '/api/admin/listy')).status).toBe(403);
  });

  it('licencja przyjmuje tylko listę z bazy', async () => {
    const id = '00000000-0000-4000-8000-000000000001';
    const zapis = async (listy: string[]) => {
      const { licencja } = (await wywolaj('GET', `/api/admin/organizacje/${id}`, undefined, administrator)).tresc as {
        licencja: object;
      };
      return wywolaj('PUT', `/api/admin/organizacje/${id}/licencja`, { ...licencja, listy }, administrator);
    };
    expect(await zapis(['umowa_powierzenia', 'nie_ma'])).toEqual({ status: 422, tresc: { kod: 'listy' } });
    const l = await lista();
    expect((await zapis(['umowa_powierzenia', l])).status).toBe(200);
    expect((await zapis(['umowa_powierzenia'])).status).toBe(200);
  });
});

it('log i dziennik nie mają treści umowy ani szkicu', async () => {
  await sprawdzona();
  expect(log.join()).not.toContain(kompletna.tekst.slice(0, 30));
  const [{ ile } = { ile: -1 }] = await s.sql<{ ile: number }>(
    "select count(*)::int as ile from redacta.dziennik where position($1 in coalesce(po::text, '')) > 0",
    [kompletna.tekst.slice(0, 30)],
  );
  expect(ile).toBe(0);
});
