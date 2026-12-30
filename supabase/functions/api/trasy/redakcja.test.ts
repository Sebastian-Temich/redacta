import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import listaPrzykladowa from '../../../../packages/silnik/dane/lista-przykladowa.json';
import kompletna from '../../../../packages/silnik/dane/umowa-przykladowa-1-kompletna.json';
import dwaBraki from '../../../../packages/silnik/dane/umowa-przykladowa-2-dwa-braki.json';
import {
  BLEDY_WSPOLNE, KONTRAKT_REDAKCJI, type ListaKontrolna, type Regulacja, type TrasaRedakcji, type TrescListy,
  type UmowaTestowaSzczegoly, type WersjaListy,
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

const TRASY = Object.keys(KONTRAKT_REDAKCJI) as TrasaRedakcji[];
/** Odpowiedzi, które wystąpiły w testach tego pliku: „trasa status kod”. */
const sprawdzone = new Set<string>();

/** Każda odpowiedź tras W-06 ma status, kod błędu i pola z kontraktu, w tym rodzaj każdego pola. */
function zgodnaZKontraktem(metoda: string, sciezka: string, status: number, tresc: unknown) {
  const trasa = TRASY.find((t) => new RegExp(`^${t.replace(/:\w+/g, '[^/]+')}$`).test(`${metoda} ${sciezka}`));
  if (!trasa) return;
  const { sukces, wyjscie, lista, bledy } = KONTRAKT_REDAKCJI[trasa];
  if (status >= 400) {
    const { kod } = tresc as { kod: string };
    const znane = [...(bledy[status] ?? []), ...((BLEDY_WSPOLNE as Record<number, readonly string[]>)[status] ?? [])];
    expect(znane, `${trasa} ${status}`).toContain(kod);
    sprawdzone.add(`${trasa} ${status} ${kod}`);
    return;
  }
  expect(status, trasa).toBe(sukces);
  expect(Array.isArray(tresc), trasa).toBe(lista);
  const elementy = (lista ? tresc : [tresc]) as Record<string, unknown>[];
  for (const e of elementy) {
    expect(Object.keys(e).sort(), trasa).toEqual(Object.keys(wyjscie).sort());
    for (const [pole, rodzaj] of Object.entries(wyjscie) as [string, string][]) {
      const w = e[pole];
      if (w === null && rodzaj.endsWith('?')) continue;
      expect(w === null ? 'null' : Array.isArray(w) ? 'array' : typeof w, `${trasa} ${pole}`).toBe(rodzaj.replace('?', ''));
    }
  }
  if (elementy.length > 0) sprawdzone.add(`${trasa} ${status}`);
}

async function wywolaj(metoda: string, sciezka: string, tresc?: unknown, kto: { token?: string } = ekspert) {
  const adres = sciezka.startsWith('/api') ? sciezka : `/api/redakcja${sciezka}`;
  const o = await s.wyslij(metoda, adres, { tresc, ...(kto.token ? { token: kto.token } : {}) });
  const wynik = { status: o.status, tresc: (await o.json()) as Record<string, unknown> };
  zgodnaZKontraktem(metoda, adres, wynik.status, wynik.tresc);
  return wynik;
}
/** Dodanie obiektu; panel nadaje każdemu formularzowi własną operację. */
async function utworz(sciezka: string, dane: object | undefined, kto = ekspert) {
  const tresc = ['/regulacje', '/umowy-testowe'].includes(sciezka) ? { operacja: randomUUID(), ...dane } : dane;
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
      ['POST', '/umowy-testowe', { ...kompletna, lista: l, operacja: randomUUID() }],
      ['POST', '/regulacje', { nazwa: 'Ustawa', numer: '1', zrodlo: 'https://prawo.example/2', operacja: randomUUID() }],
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
    const dane = { nazwa: 'Ustawa', numer: '1', zrodlo: 'https://prawo.example', operacja: randomUUID(), ...zmiana };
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

  // Reguły przeglądu ogólnego sprawdza przeglad.test.ts, a tu są odmowy z kontraktu.
  it('W-19: drugi przegląd daje 409, a zastąpiony punkt spoza przeglądu 422', async () => {
    await utworz('/listy', { nazwa: 'Przegląd przykładowy', rodzaj: 'ogolna' });
    expect(await wywolaj('POST', '/listy', { nazwa: 'Drugi przegląd', rodzaj: 'ogolna' })).toEqual({
      status: 409, tresc: { kod: 'przeglad_istnieje' },
    });
    const l = await lista();
    const { rewizja } = await wersja(l);
    const dane = { rewizja, powod: 'Zmiana przykładowa', tresc: tresc((t) => (t.zastepuje = ['nie-ma'])) };
    expect(await wywolaj('PUT', adres(l), dane)).toEqual({ status: 422, tresc: { kod: 'zastapiony_punkt' } });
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
    expect(u).toEqual({ ...kompletna, id, lista: l, oczekiwany_rodzaj: null, rewizja: 1 });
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

describe('ponowienie po utracie odpowiedzi', () => {
  const ile = async (tabela: 'regulacje' | 'umowy_testowe', id: string) => {
    const [w] = await s.sql<{ wiersze: number; wpisy: number }>(
      `select (select count(*)::int from redacta.${tabela} where operacja = (select operacja from redacta.${tabela} where id = $1)) as wiersze,
         (select count(*)::int from redacta.dziennik where obiekt_id = $1) as wpisy`,
      [id],
    );
    return w;
  };

  it('ta sama regulacja jest zapisana raz, a inna treść z tą samą operacją daje 409', async () => {
    const dane = { nazwa: 'Ustawa ponowiona', numer: '7', zrodlo: 'https://prawo.example/7', operacja: randomUUID() };
    const pierwsza = await wywolaj('POST', '/regulacje', dane);
    expect(pierwsza.status).toBe(201);
    expect(await wywolaj('POST', '/regulacje', dane)).toEqual(pierwsza);
    expect(await ile('regulacje', pierwsza.tresc.id as string)).toEqual({ wiersze: 1, wpisy: 1 });
    expect(await wywolaj('POST', '/regulacje', { ...dane, numer: '8' })).toEqual({
      status: 409, tresc: { kod: 'operacja_uzyta' },
    });
    // Nowy formularz z tą samą treścią to osobne dodanie.
    expect((await wywolaj('POST', '/regulacje', { ...dane, operacja: randomUUID() })).tresc.id).not.toBe(pierwsza.tresc.id);
  });

  it('ta sama umowa testowa jest zapisana raz, a inna treść z tą samą operacją daje 409', async () => {
    const l = await lista();
    const dane = { ...dwaBraki, lista: l, operacja: randomUUID() };
    const pierwsza = await wywolaj('POST', '/umowy-testowe', dane);
    expect(pierwsza.status).toBe(201);
    expect(await wywolaj('POST', '/umowy-testowe', dane)).toEqual(pierwsza);
    expect(await ile('umowy_testowe', pierwsza.tresc.id as string)).toEqual({ wiersze: 1, wpisy: 1 });
    expect((await wersja(l)).dokumenty).toHaveLength(2);
    expect(await wywolaj('POST', '/umowy-testowe', { ...dane, tekst: `${dwaBraki.tekst}\nZmiana.` })).toEqual({
      status: 409, tresc: { kod: 'operacja_uzyta' },
    });
  });

  it.each([[undefined], ['x'], [7]])('operacja %j daje 422', async (operacja) => {
    const odmowa = { status: 422, tresc: { kod: 'niepoprawne_dane' } };
    const regulacjaDane = { nazwa: 'Ustawa', numer: '1', zrodlo: 'https://prawo.example', operacja };
    expect(await wywolaj('POST', '/regulacje', regulacjaDane)).toEqual(odmowa);
    expect(await wywolaj('POST', '/umowy-testowe', { ...kompletna, lista: 'umowa_powierzenia', operacja })).toEqual(odmowa);
  });
});

describe('kontrakt', () => {
  const NIEZNANY = '00000000-0000-4000-8000-00000000ffff';
  const dlugi = 'x'.repeat(20_001);
  const adresTrasy = (trasa: TrasaRedakcji, id = NIEZNANY) => {
    const [metoda, sciezka] = trasa.split(' ') as [string, string];
    return [metoda, sciezka.replace(':id', id).replace(':numer', '1.0')] as const;
  };

  it('opisuje dokładnie te trasy /api/redakcja, które ma API', () => {
    const wApi = s.api.routes.filter((r) => r.method !== 'ALL' && r.path.startsWith('/api/redakcja/')).map((r) => `${r.method} ${r.path}`);
    expect([...new Set(wApi)].sort()).toEqual(TRASY.filter((t) => t.includes(' /api/redakcja/')).sort());
  });

  it.each(TRASY)('%s: odmowy wspólne', async (trasa) => {
    const [metoda, sciezka] = adresTrasy(trasa);
    const { role } = KONTRAKT_REDAKCJI[trasa];
    const odmowa = async (kto: { token?: string }, status: number, kod: string) =>
      expect(await wywolaj(metoda, sciezka, metoda === 'GET' ? undefined : {}, kto)).toMatchObject({ status, tresc: { kod } });
    await odmowa({}, 401, 'brak_sesji');
    await odmowa(await s.kontoIskt([...role], false), 403, 'brak_drugiego_skladnika');
    await odmowa(role.includes('administrator') ? obie : administrator, 403, 'brak_roli');

    const k = await s.kontoIskt([...role]);
    s.awaria.limit = true;
    try {
      await odmowa(k, 503, 'auth_niedostepne');
    } finally {
      s.awaria.limit = false;
    }
    const baza = vi.spyOn(s.zaleznosci.baza, 'jakoOsoba').mockRejectedValue(new Error('awaria'));
    await odmowa(k, 500, 'blad_serwera');
    baza.mockRestore();
    await s.sql("update auth.sessions set created_at = now() - interval '31 days' where user_id = $1", [k.id]);
    await odmowa(k, 401, 'sesja_wygasla');
  });

  it('404 na każdej trasie z identyfikatorem i dla nieznanej listy umowy', async () => {
    const dane = {
      wersja: 1, rewizja: 1, nazwa: 'Ustawa', numer: '1', zrodlo: 'https://prawo.example', oznaczenie: 'art. 1',
      od: '2026-01-01', do: null, powod: 'Zmiana przykładowa', umowa: NIEZNANY, uzasadnienie: null,
    };
    for (const trasa of TRASY.filter((t) => t.includes(':id'))) {
      const [metoda, sciezka] = adresTrasy(trasa, trasa.includes('/listy/') ? 'nie_ma' : NIEZNANY);
      const cialo = trasa.includes('/umowy-testowe') ? { ...kompletna, rewizja: 1 } : trasa.endsWith('/:numer') ? { ...dane, tresc: tresc() } : { ...dane, tresc: 'Treść' };
      expect(await wywolaj(metoda, sciezka, metoda === 'GET' ? undefined : cialo, obie), trasa).toEqual({
        status: 404, tresc: { kod: 'nie_znaleziono' },
      });
    }
    const umowa = { ...kompletna, lista: 'nie_ma', operacja: randomUUID() };
    expect((await wywolaj('POST', '/umowy-testowe', umowa)).status).toBe(404);
  });

  it('422 dla ciała, które nie jest obiektem, i dla pola złego typu albo za długiego', async () => {
    const l = await lista();
    const [{ id: umowa } = { id: '' }] = (await wersja(l)).dokumenty;
    const { rewizja } = await wersja(l);
    const reg = { nazwa: 'Ustawa', numer: '1', zrodlo: 'https://prawo.example', operacja: randomUUID(), wersja: 1 };
    const prz = { oznaczenie: 'art. 77', tresc: 'Treść', od: '2026-01-01', do: null, wersja: 1 };
    // Bez opublikowanej listy, bo tam zmianę zatrzymuje `przepis_uzyty`.
    const { id: wolny } = await utworz(`/regulacje/${regulacja}/przepisy`, { ...prz, oznaczenie: 'art. 78' });
    const um = { ...kompletna, lista: l, operacja: randomUUID(), rewizja: 1 };
    const zle: [string, string, object, Record<string, unknown>[], string[]][] = [];
    for (const [metoda, sciezka] of [['POST', '/regulacje'], ['PUT', `/regulacje/${regulacja}`]] as const) {
      zle.push([metoda, sciezka, reg, [{ nazwa: 7 }, { numer: 7 }, { zrodlo: dlugi }], ['nazwa', 'numer', 'zrodlo']]);
    }
    for (const [metoda, sciezka] of [['POST', `/regulacje/${regulacja}/przepisy`], ['PUT', `/przepisy/${wolny}`]] as const) {
      zle.push([
        metoda, sciezka, prz,
        [{ oznaczenie: 7 }, { tresc: dlugi }, { od: 7 }, { do: 7 }, { od: '2026-02-30' }, { tresc: ' ' }],
        ['oznaczenie', 'tresc', 'od', 'do', 'daty', 'przepis'],
      ]);
    }
    for (const [metoda, sciezka] of [['POST', '/umowy-testowe'], ['PUT', `/umowy-testowe/${umowa}`]] as const) {
      zle.push([
        metoda, sciezka, um, [{ fikcyjna: false }, { nazwa: '' }, { tekst: '' }, { oczekiwane: {} }],
        ['fikcyjna', 'nazwa_umowy', 'tekst_umowy', 'oczekiwane'],
      ]);
    }
    zle.push(['POST', '/listy', {}, [{ nazwa: 7 }], ['nazwa']]);
    zle.push(['PUT', adres(l), { rewizja, powod: 'Zmiana przykładowa', tresc: tresc() }, [{ powod: 7 }], ['powod']]);
    zle.push([
      'POST', `${adres(l)}/publikacja`, { rewizja, od: null, uzasadnienie: null },
      [{ od: 7 }, { od: '2026-02-30' }, { uzasadnienie: 7 }], ['od', 'daty', 'uzasadnienie'],
    ]);
    for (const [metoda, sciezka, dobre, zmiany, kody] of zle) {
      const kto = sciezka.endsWith('/publikacja') ? zatwierdzajacy : ekspert;
      for (const [i, zmiana] of zmiany.entries()) {
        expect(await wywolaj(metoda, sciezka, { ...dobre, ...zmiana }, kto), `${metoda} ${sciezka} ${kody[i]}`).toEqual({
          status: 422, tresc: { kod: kody[i] },
        });
      }
    }
    for (const trasa of TRASY.filter((t) => KONTRAKT_REDAKCJI[t].wejscie)) {
      const [metoda, sciezka] = adresTrasy(trasa, trasa.includes('/listy/') ? l : NIEZNANY);
      const kto = KONTRAKT_REDAKCJI[trasa].role.includes('administrator') ? administrator : obie;
      expect(await wywolaj(metoda, sciezka, [], kto), trasa).toEqual({ status: 422, tresc: { kod: 'niepoprawne_dane' } });
    }
  });

  it('PUT: zła regulacja i nachodzące daty dają 422, a stara wersja przepisu 409', async () => {
    const dodaj = async (od: string, koniec: string | null) =>
      (await utworz(`/regulacje/${regulacja}/przepisy`, { oznaczenie: 'art. 88', tresc: 'Treść', od, do: koniec })).id!;
    await dodaj('2020-01-01', '2020-12-31');
    const id = await dodaj('2021-01-01', null);
    const zmien = (zmiana: object) =>
      wywolaj('PUT', `/przepisy/${id}`, { wersja: 1, oznaczenie: 'art. 88', tresc: 'Treść', od: '2021-01-01', do: null, ...zmiana });
    expect(await zmien({ od: '2020-06-01' })).toEqual({ status: 422, tresc: { kod: 'daty_nachodza' } });
    expect(await zmien({ wersja: 9 })).toEqual({ status: 409, tresc: { kod: 'konflikt_wersji' } });
    const { wersja: w } = ((await wywolaj('GET', '/regulacje')).tresc as unknown as Regulacja[]).find((r) => r.id === regulacja)!;
    const dane = { nazwa: 'Ustawa', numer: '1', zrodlo: 'http://prawo.example', wersja: w };
    expect(await wywolaj('PUT', `/regulacje/${regulacja}`, dane)).toEqual({ status: 422, tresc: { kod: 'regulacja' } });
  });

  it('409 konflikt_wersji: publikacja starej rewizji i zmiana umowy w trakcie testu', async () => {
    const l = await sprawdzona();
    expect(await wywolaj('POST', `${adres(l)}/publikacja`, { rewizja: 1, od: null, uzasadnienie: null }, zatwierdzajacy)).toEqual({
      status: 409, tresc: { kod: 'konflikt_wersji' },
    });
    const [{ id } = { id: '' }] = (await wersja(l)).dokumenty;
    const { baza } = s.zaleznosci;
    const prawdziwa = baza.jakoOsoba;
    let numer = 0;
    const podglad = vi.spyOn(baza, 'jakoOsoba').mockImplementation(async (kto, praca) => {
      // Sesja, odczyt treści, zapis wyniku: zmiana wchodzi przed zapisem.
      if (++numer === 3) await s.sql("update redacta.umowy_testowe set tekst = tekst || ' zmiana' where id = $1", [id]);
      return prawdziwa(kto, praca);
    });
    try {
      expect(await wywolaj('POST', `${adres(l)}/testy`, { umowa: id })).toEqual({ status: 409, tresc: { kod: 'konflikt_wersji' } });
    } finally {
      podglad.mockRestore();
    }
    expect((await wersja(l)).dokumenty[0]!.wyniki).toBeNull();
  });

  // Ostatni w tym bloku: korzysta z odpowiedzi zebranych przez wszystkie testy pliku.
  it('każdy sukces i każdy kod odmowy z kontraktu ma test', () => {
    const oczekiwane = TRASY.flatMap((t) => {
      const { sukces, bledy } = KONTRAKT_REDAKCJI[t];
      const kody = [bledy, BLEDY_WSPOLNE].flatMap((b) =>
        Object.entries(b as Record<string, readonly string[]>).flatMap(([status, k]) => k.map((kod) => `${t} ${status} ${kod}`)),
      );
      return [`${t} ${sukces}`, ...kody];
    });
    expect(oczekiwane.filter((o) => !sprawdzone.has(o))).toEqual([]);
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
