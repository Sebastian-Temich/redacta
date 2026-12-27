// @vitest-environment happy-dom
/** Od wysłania do końca odświeżenia nic wpisanego nie może zginąć: każdy formularz stron z list i publikacji. */
import type { ListaKontrolna, Regulacja, RolaIskt, UmowaTestowaSzczegoly, WersjaListy } from '@redacta/kontrakt';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ADMINISTRATOR, ID, organizacja, otworz, posprzataj, wpisz, type Trasy } from '../testy.tsx';

afterEach(posprzataj);

const ADRES = '/api/redakcja/listy/umowa_powierzenia/wersje/2.4';
const PRZEPIS = '00000000-0000-4000-8000-0000000000c1';
const AWARIA ='Nie udało się zapisać. Wpisane dane zostały. Spróbuj ponownie.';
const regulacje: Regulacja[] = [{
  id: 'r1', nazwa: 'Ustawa przykładowa', numer: '1', zrodlo: 'https://prawo.example', wersja: 1,
  przepisy: [{ id: PRZEPIS, oznaczenie: 'art. 28', tresc: 'Treść', od: '2018-05-25', do: null, wersja: 1 }],
}];
const lista: ListaKontrolna = {
  id: 'umowa_powierzenia', nazwa: 'Umowa powierzenia', obowiazujaca: null,
  wersje: [{ numer: '2.4', stan: 'opublikowana', obowiazuje_od: '2026-01-01T00:00:00Z' }],
};
const umowa: UmowaTestowaSzczegoly = {
  id: 'd1', lista: lista.id, nazwa: 'Dokument pierwszy', fikcyjna: true, tekst: 'Tekst', oczekiwane: { audyt: 'jest' }, rewizja: 1,
};
const umowaNaLiscie = { id: 'd1', lista: lista.id, nazwa: umowa.nazwa, punkty: 1 };
const wersja: WersjaListy = {
  lista: { id: lista.id, nazwa: lista.nazwa }, numer: '2.4', stan: 'szkic', rewizja: 5, powod: null, obowiazuje_od: null,
  tresc: {
    nazwa: lista.nazwa, stan_prawny: '2026-01-01',
    punkty: [{
      id: 'audyt', nazwa: 'Audyt', pytanie: 'Czy jest audyt?', podstawa: 'art. 28', waga: 'krytyczny', frazy: ['audyt'],
      warunek: 'Jest audyt.', przepisy: [PRZEPIS],
    }],
  },
  poprzednia: null, obowiazujaca: null, po_wycofaniu: null, wlasny: true, wlasne_szkice: true,
  ocena: { dokumenty: 1, sprawdzone: 1, rozne: 0, zaliczone: true },
  dokumenty: [{ id: 'd1', nazwa: umowa.nazwa, oczekiwane: { audyt: 'jest' }, wyniki: { audyt: 'jest' }, poprzednie: null }],
};
const opublikowana: WersjaListy = { ...wersja, stan: 'opublikowana', obowiazujaca: '2.4', obowiazuje_od: '2026-01-01T00:00:00Z' };

const przycisk = (name: string) => screen.getByRole('button', { name });
const pole = (etykieta: string) => screen.getByLabelText(etykieta) as HTMLInputElement;
const zablokowany = (e: Element) => e.closest('fieldset[disabled]') !== null;
const kontrolki = (f: Element) => [...f.querySelectorAll<HTMLInputElement>('input, select, textarea, button')];
const wartosci = (f: Element) => kontrolki(f).filter((k) => k.tagName !== 'BUTTON').map((k) => (k.type === 'checkbox' ? k.checked : k.value));
const status = async (tekst: string) =>
  waitFor(() => expect(screen.getAllByRole('status').map((a) => a.textContent)).toContain(tekst));
/** Kliknięcie przenosi fokus na przycisk, czego `fireEvent` sam nie robi. */
const nacisnij = (e: HTMLElement) => {
  e.focus();
  fireEvent.click(e);
};

/** API, w którym zapis i pierwsze odświeżenie po nim czekają na zwolnienie. */
function opoznione(dane: Record<string, unknown>, zapis: string, odswiezenie: string, statusZapisu = 200) {
  const czekaja: Record<string, () => void> = {};
  const czekaj = (co: string) => new Promise<void>((ok) => (czekaja[co] = ok));
  let zapisano = false;
  const trasy: Trasy = Object.fromEntries(
    Object.entries(dane).map(([trasa, tresc]) => [trasa, async () => {
      if (zapisano && trasa === odswiezenie) await czekaj('odświeżenie');
      return { status: 200, tresc };
    }]),
  );
  trasy[zapis] = async () => {
    await czekaj('zapis');
    zapisano = true;
    return { status: statusZapisu, tresc: statusZapisu === 200 ? { id: 'x', lista: lista.id, numer: '2.4', rewizja: 6 } : {} };
  };
  const zwolnij = async (co: 'zapis' | 'odświeżenie') => {
    await waitFor(() => expect(czekaja[co]).toBeTruthy());
    czekaja[co]!();
  };
  return { trasy, zwolnij, czekaNa: (co: string) => waitFor(() => expect(czekaja[co]).toBeTruthy()) };
}

interface Przypadek {
  nazwa: string;
  adres: string;
  role: RolaIskt[];
  dane: Record<string, unknown>;
  zapis: string;
  odswiezenie: string;
  /** Otwiera formularz i wpisuje zmianę. */
  przygotuj: () => Promise<void>;
  /** Kontrolka, która wysyła formularz. */
  wyslij: () => HTMLElement;
  sukces: string;
}

const STRONA_PRZEPISOW = {
  adres: '/przepisy', role: ['ekspert'] as RolaIskt[], dane: { 'GET /api/redakcja/regulacje': regulacje },
  odswiezenie: 'GET /api/redakcja/regulacje', sukces: 'Zapisano.',
};
const STRONA_DOKUMENTOW = {
  adres: '/dokumenty-testowe', role: ['ekspert'] as RolaIskt[],
  dane: {
    'GET /api/redakcja/umowy-testowe': [umowaNaLiscie], 'GET /api/redakcja/umowy-testowe/d1': umowa,
    'GET /api/redakcja/listy': [lista], [`GET ${ADRES}`]: wersja,
  },
  odswiezenie: 'GET /api/redakcja/umowy-testowe', wyslij: () => przycisk('Zapisz dokument'), sukces: 'Zapisano.',
};
const stronaWersji = (w: WersjaListy, ...role: RolaIskt[]) => ({
  adres: `/listy/${lista.id}/wersje/2.4`, role,
  dane: { [`GET ${ADRES}`]: w, 'GET /api/redakcja/regulacje': regulacje, 'GET /api/redakcja/listy': [lista] },
  odswiezenie: `GET ${ADRES}`,
});
const UZASADNIENIE = 'Uzasadnienie zatwierdzenia własnego szkicu';

const FORMULARZE: Przypadek[] = [
  {
    nazwa: 'nowa regulacja', ...STRONA_PRZEPISOW, zapis: 'POST /api/redakcja/regulacje',
    przygotuj: async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Dodaj regulację' }));
      wpisz('Nazwa regulacji', 'Nowa ustawa');
    },
    wyslij: () => przycisk('Zapisz regulację'),
  },
  {
    nazwa: 'zmiana regulacji', ...STRONA_PRZEPISOW, zapis: 'PUT /api/redakcja/regulacje/r1',
    przygotuj: async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Zmień regulację: Ustawa przykładowa' }));
      wpisz('Numer', '2');
    },
    wyslij: () => przycisk('Zapisz regulację'),
  },
  {
    nazwa: 'nowy przepis', ...STRONA_PRZEPISOW, zapis: 'POST /api/redakcja/regulacje/r1/przepisy',
    przygotuj: async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Dodaj przepis: Ustawa przykładowa' }));
      wpisz('Tekst przepisu', 'Nowa treść');
    },
    wyslij: () => przycisk('Zapisz przepis'),
  },
  {
    nazwa: 'zmiana przepisu', ...STRONA_PRZEPISOW, zapis: `PUT /api/redakcja/przepisy/${PRZEPIS}`,
    przygotuj: async () => {
      fireEvent.click(await screen.findByRole('button', { name: /^Zmień: art\. 28/ }));
      wpisz('Tekst przepisu', 'Zmieniona treść');
    },
    wyslij: () => przycisk('Zapisz przepis'),
  },
  {
    nazwa: 'nowa umowa testowa', ...STRONA_DOKUMENTOW, zapis: 'POST /api/redakcja/umowy-testowe',
    przygotuj: async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Dodaj dokument' }));
      await screen.findByLabelText('Audyt');
      wpisz('Nazwa dokumentu', 'Dokument drugi');
      wpisz('Tekst dokumentu', 'Nowy tekst');
      wpisz('Audyt', 'brak');
    },
  },
  {
    nazwa: 'zmiana umowy testowej', ...STRONA_DOKUMENTOW, zapis: 'PUT /api/redakcja/umowy-testowe/d1',
    przygotuj: async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Zmień: Dokument pierwszy' }));
      await screen.findByLabelText('Audyt');
      wpisz('Tekst dokumentu', 'Zmieniony tekst');
    },
  },
  {
    nazwa: 'szkic listy', ...stronaWersji(wersja, 'ekspert'), zapis: `PUT ${ADRES}`,
    przygotuj: async () => {
      await screen.findByLabelText('Pytanie kontrolne');
      wpisz('Pytanie kontrolne', 'Czy to pytanie zostanie?');
      wpisz('Powód zmiany', 'Nowe pytanie');
    },
    wyslij: () => przycisk('Zapisz szkic'), sukces: 'Szkic jest zapisany.',
  },
  {
    nazwa: 'publikacja', ...stronaWersji(wersja, 'zatwierdzajacy'), zapis: `POST ${ADRES}/publikacja`,
    przygotuj: async () => {
      await screen.findByLabelText(UZASADNIENIE);
      wpisz(UZASADNIENIE, 'Druga osoba jest na urlopie');
    },
    wyslij: () => przycisk('Zatwierdź i opublikuj'), sukces: 'Opublikowano wersję 2.4.',
  },
  {
    nazwa: 'wycofanie', ...stronaWersji(opublikowana, 'zatwierdzajacy'), zapis: `POST ${ADRES}/wycofanie`,
    przygotuj: async () => void fireEvent.click(await screen.findByRole('button', { name: 'Wycofaj' })),
    wyslij: () => przycisk('Wycofaj wersję'), sukces: 'Wycofano wersję 2.4.',
  },
  {
    nazwa: 'ustawienie na stronie Konta ISKT', adres: '/konta', role: ['administrator'],
    dane: { 'GET /api/admin/konta': [], 'GET /api/admin/ustawienia': { wlasne_szkice: true } },
    zapis: 'PUT /api/admin/ustawienia', odswiezenie: 'GET /api/admin/ustawienia',
    przygotuj: async () => void (await screen.findByLabelText('Autor może zatwierdzić własny szkic')),
    wyslij: () => pole('Autor może zatwierdzić własny szkic'), sukces: 'Zapisano.',
  },
  {
    nazwa: 'licencja', adres: `/klienci/${ID}`, role: ['administrator'],
    dane: {
      [`GET /api/admin/organizacje/${ID}`]: organizacja(), 'GET /api/admin/listy': [{ id: lista.id, nazwa: lista.nazwa }],
    },
    zapis: `PUT /api/admin/organizacje/${ID}/licencja`, odswiezenie: `GET /api/admin/organizacje/${ID}`,
    przygotuj: async () => {
      await screen.findByLabelText('Umowa powierzenia');
      wpisz('Ważna do', '2027-01-01');
      wpisz('Stan licencji', 'aktywna');
    },
    wyslij: () => przycisk('Zapisz licencję'), sukces: 'Zapisano.',
  },
];

const wejdz = (p: Pick<Przypadek, 'adres' | 'role'>, trasy: Trasy) => otworz(p.adres, trasy, { stan: { ...ADMINISTRATOR, role: p.role } });

describe.each(FORMULARZE)('$nazwa', (p) => {
  it('jest zablokowany od wysłania do końca odświeżenia, a fokus nie ginie', async () => {
    const api = opoznione(p.dane, p.zapis, p.odswiezenie);
    const { zapisy } = wejdz(p, api.trasy);
    await p.przygotuj();
    const wyzwalacz = p.wyslij();
    const formularz = wyzwalacz.closest('form')!;
    expect(kontrolki(formularz).some(zablokowany)).toBe(false);

    nacisnij(wyzwalacz);
    await api.czekaNa('zapis');
    expect(kontrolki(formularz).filter((k) => !zablokowany(k))).toEqual([]);
    expect(document.activeElement).toBe(formularz);
    fireEvent.submit(formularz);

    await api.zwolnij('zapis');
    await api.czekaNa('odświeżenie');
    expect(kontrolki(formularz).filter((k) => !zablokowany(k))).toEqual([]);
    expect(document.activeElement).toBe(formularz);

    await api.zwolnij('odświeżenie');
    await status(p.sukces);
    expect(document.activeElement!.textContent).toBe(p.sukces);
    expect(document.querySelector('fieldset[disabled]')).toBeNull();
    expect(zapisy()).toHaveLength(1);
  });

  it('po błędzie zapisu wraca z wpisaną treścią i fokusem tam, gdzie był', async () => {
    const api = opoznione(p.dane, p.zapis, p.odswiezenie, 500);
    wejdz(p, api.trasy);
    await p.przygotuj();
    const wyzwalacz = p.wyslij();
    const formularz = wyzwalacz.closest('form')!;
    const wpisane = wartosci(formularz);
    nacisnij(wyzwalacz);
    await api.zwolnij('zapis');
    expect((await within(formularz).findByRole('alert')).textContent).toBe(AWARIA);
    expect(kontrolki(formularz).some(zablokowany)).toBe(false);
    expect(wartosci(formularz)).toEqual(wpisane);
    expect(document.activeElement).toBe(wyzwalacz);
  });
});

describe('listy', () => {
  const LISTY = { adres: '/listy', role: ['ekspert'] as RolaIskt[] };
  const dane = { 'GET /api/redakcja/listy': [lista], [`GET ${ADRES}`]: wersja, 'GET /api/redakcja/regulacje': regulacje };
  const nazwa = async () => {
    // Pole jest od razu, a ten przycisk dopiero po wczytaniu list.
    await screen.findByRole('button', { name: 'Utwórz szkic: Umowa powierzenia' });
    wpisz('Nazwa listy', 'Regulamin');
  };

  it.each([
    ['nowa lista', 'POST /api/redakcja/listy', 'Dodaj listę'],
    ['nowa wersja', 'POST /api/redakcja/listy/umowa_powierzenia/szkic', 'Utwórz szkic: Umowa powierzenia'],
  ])('%s: formularz i „Utwórz szkic” są zablokowane do przejścia na szkic', async (_nazwa, zapis, wyzwalacz) => {
    const api = opoznione(dane, zapis, '');
    const { zapisy } = wejdz(LISTY, api.trasy);
    await nazwa();
    const formularz = pole('Nazwa listy').closest('form')!;
    const szkic = przycisk('Utwórz szkic: Umowa powierzenia') as HTMLButtonElement;
    nacisnij(przycisk(wyzwalacz));
    await api.czekaNa('zapis');
    expect(kontrolki(formularz).filter((k) => !zablokowany(k))).toEqual([]);
    expect(szkic.disabled).toBe(true);
    fireEvent.submit(formularz);
    await api.zwolnij('zapis');
    await screen.findByRole('heading', { level: 1, name: 'Umowa powierzenia, szkic wersji 2.4' });
    expect(zapisy()).toHaveLength(1);
  });

  it.each([
    ['nowa lista', 'POST /api/redakcja/listy', 'Dodaj listę'],
    ['nowa wersja', 'POST /api/redakcja/listy/umowa_powierzenia/szkic', 'Utwórz szkic: Umowa powierzenia'],
  ])('%s: po błędzie wpisana nazwa zostaje, a pole jest aktywne', async (_nazwa, zapis, wyzwalacz) => {
    const api = opoznione(dane, zapis, '', 500);
    wejdz(LISTY, api.trasy);
    await nazwa();
    nacisnij(przycisk(wyzwalacz));
    await api.zwolnij('zapis');
    expect((await screen.findByRole('alert')).textContent).toBe(AWARIA);
    expect([pole('Nazwa listy').value, zablokowany(pole('Nazwa listy'))]).toEqual(['Regulamin', false]);
    expect(document.activeElement).toBe(przycisk(wyzwalacz));
  });
});

describe('inna czynność na tej samej stronie, po której formularz znika albo wczytuje się od nowa', () => {
  it.each([
    ['publikacji', `POST ${ADRES}/publikacja`, 'Zatwierdź i opublikuj', 'Opublikowano wersję 2.4.'],
    ['testów', `POST ${ADRES}/testy`, 'Uruchom testy', 'Testy przeszły. Możesz przekazać wersję do zatwierdzenia.'],
  ])('szkic jest zablokowany w trakcie %s', async (_nazwa, zapis, nazwaPrzycisku, tekst) => {
    const strona = stronaWersji(wersja, 'ekspert', 'zatwierdzajacy');
    const api = opoznione(strona.dane, zapis, strona.odswiezenie);
    wejdz(strona, api.trasy);
    await screen.findByLabelText('Pytanie kontrolne');
    nacisnij(przycisk(nazwaPrzycisku));
    await api.czekaNa('zapis');
    expect(zablokowany(pole('Pytanie kontrolne'))).toBe(true);
    await api.zwolnij('zapis');
    await api.czekaNa('odświeżenie');
    expect(zablokowany(pole('Pytanie kontrolne'))).toBe(true);
    await api.zwolnij('odświeżenie');
    await status(tekst);
    expect(zablokowany(pole('Pytanie kontrolne'))).toBe(false);
  });

  it('uzasadnienie publikacji jest zablokowane w trakcie zapisu szkicu', async () => {
    const strona = stronaWersji(wersja, 'ekspert', 'zatwierdzajacy');
    const api = opoznione(strona.dane, `PUT ${ADRES}`, strona.odswiezenie);
    wejdz(strona, api.trasy);
    await screen.findByLabelText(UZASADNIENIE);
    nacisnij(przycisk('Zapisz szkic'));
    await api.czekaNa('zapis');
    expect(zablokowany(pole(UZASADNIENIE))).toBe(true);
    await api.zwolnij('zapis');
    await api.zwolnij('odświeżenie');
    await status('Szkic jest zapisany.');
    expect(zablokowany(pole(UZASADNIENIE))).toBe(false);
  });

  it('w trakcie zapisu dokumentu testowego nie można otworzyć innego, a w trakcie otwierania zmieniać otwartego', async () => {
    const api = opoznione(STRONA_DOKUMENTOW.dane, 'POST /api/redakcja/umowy-testowe', '', 500);
    let otworzono: (() => void) | undefined;
    wejdz(STRONA_DOKUMENTOW, {
      ...api.trasy,
      'GET /api/redakcja/umowy-testowe/d1': () => new Promise((ok) => (otworzono = () => ok({ status: 200, tresc: umowa }))),
    });
    await FORMULARZE.find((f) => f.nazwa === 'nowa umowa testowa')!.przygotuj();
    const zmien = przycisk('Zmień: Dokument pierwszy') as HTMLButtonElement;
    nacisnij(przycisk('Zapisz dokument'));
    await api.czekaNa('zapis');
    expect(zmien.disabled).toBe(true);
    await api.zwolnij('zapis');
    await screen.findByText(AWARIA);
    expect(zmien.disabled).toBe(false);

    nacisnij(zmien);
    await waitFor(() => expect(otworzono).toBeTruthy());
    expect(zablokowany(pole('Tekst dokumentu'))).toBe(true);
    otworzono!();
    await screen.findByRole('heading', { name: 'Zmień dokument: Dokument pierwszy' });
    // Błąd poprzedniego formularza nie przechodzi do nowego.
    expect(screen.queryByText(AWARIA)).toBeNull();
    expect(zablokowany(pole('Tekst dokumentu'))).toBe(false);
  });
});
