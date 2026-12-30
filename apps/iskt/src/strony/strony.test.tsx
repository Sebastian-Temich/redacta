// @vitest-environment happy-dom
import type { KontoIskt, OrganizacjaSzczegoly } from '@redacta/kontrakt';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ID, kliknij, organizacja, otworz, posprzataj, wpisz, type Trasy } from '../testy.tsx';
import { zmiany } from './Dziennik.tsx';

afterEach(posprzataj);

const ADRES = `/api/admin/organizacje/${ID}`;
const LISTY = [{ id: 'umowa_powierzenia', nazwa: 'Umowa powierzenia' }, { id: 'regulamin_uslug', nazwa: 'Regulamin usług' }];
/** Komunikat razem z przyciskiem ponowienia. */
const BLAD_ODCZYTU = 'Nie udało się pobrać danych. Spróbuj ponownie.Spróbuj ponownie';
const alarm = async (tekst: string) =>
  waitFor(() => expect(screen.getAllByRole('alert').map((a) => a.textContent)).toContain(tekst));
const status = async (tekst: string) =>
  waitFor(() => expect(screen.getAllByRole('status').map((a) => a.textContent)).toContain(tekst));
const pole = (etykieta: string) => screen.getByLabelText(etykieta) as HTMLInputElement;

async function klient(trasy: Trasy, o: OrganizacjaSzczegoly | (() => OrganizacjaSzczegoly) = organizacja()) {
  const wynik = otworz(`/klienci/${ID}`, {
    [`GET ${ADRES}`]: () => ({ status: 200, tresc: typeof o === 'function' ? o() : o }),
    'GET /api/admin/listy': () => ({ status: 200, tresc: LISTY }),
    ...trasy,
  });
  await screen.findByRole('heading', { level: 1, name: 'Gmina Przykładowa' });
  await screen.findByLabelText('Umowa powierzenia');
  return wynik;
}

describe('lista klientów', () => {
  it('pusta ma treść z karty', async () => {
    otworz('/klienci', { 'GET /api/admin/organizacje': () => ({ status: 200, tresc: [] }) });
    await screen.findByText('Nie ma jeszcze klientów. Dodaj pierwszą organizację.');
  });

  it('pokazuje licencję, datę i stan słowem, a awarię można ponowić', async () => {
    let dziala = false;
    otworz('/klienci', {
      'GET /api/admin/organizacje': () =>
        dziala
          ? { status: 200, tresc: [{ id: ID, nazwa: 'Gmina', typ: 'samorzad', jednostki: 2, stanowiska: 25, osoby: 7, stan: 'zalegla_platnosc', wazna_do: '2026-12-20', demo: null }] }
          : { status: 500 },
    });
    await alarm('Nie udało się pobrać danych. Spróbuj ponownie.Spróbuj ponownie');
    dziala = true;
    kliknij('Spróbuj ponownie');
    const wiersz = (await screen.findByRole('link', { name: 'Gmina' })).closest('tr')!;
    expect([...wiersz.cells].map((k) => k.textContent)).toEqual([
      'Gmina', 'Samorząd', '2 jednostki, 25 stanowisk', '20.12.2026', 'Zaległa płatność', '7',
    ]);
  });
});

it('W-23 R8: klient indywidualny ma dane i postęp, bez dodawania osób, licencji i danych organizacji', async () => {
  const o = organizacja({ nazwa: 'Maria Przykładna', nip: null, typ: 'osoba', demo: { wykorzystane: 2, limit: 5 } });
  o.jednostki[0]!.stanowiska = 1;
  o.licencja = { ...o.licencja, rodzaj: 'demo', stan: 'probna' };
  otworz(`/klienci/${ID}`, { [`GET ${ADRES}`]: () => ({ status: 200, tresc: o }) });
  await screen.findByRole('heading', { level: 1, name: 'Maria Przykładna' });
  expect(screen.getAllByRole('definition').map((d) => d.textContent)).toEqual([
    'jan.testowy@gmina.example', 'Osoba indywidualna', '1 stanowisko', '2 z 5 sprawdzeń',
  ]);
  expect(screen.getByText('Demo')).toBeTruthy();
  expect(screen.queryByRole('form')).toBeNull();
  expect(within(screen.getByRole('main')).getAllByRole('button').map((p) => p.textContent)).toEqual(['Zablokuj']);
});

describe('nowa organizacja', () => {
  const wypelnij = () => {
    wpisz('Nazwa organizacji', 'Gmina Przykładowa');
    wpisz('NIP', '111-111-11-11');
    wpisz('Typ', 'samorzad');
    wpisz('Jednostka 1', 'Urząd Gminy');
  };

  it('W-05/K2: w trakcie blokuje przycisk, drugie kliknięcie nic nie wysyła, a po zapisie widać szkic', async () => {
    let odpowiedz!: (o: { status: number; tresc: unknown }) => void;
    const { zapisy } = otworz('/klienci/nowa', {
      'POST /api/admin/organizacje': () => new Promise((ok) => (odpowiedz = ok)),
      [`GET ${ADRES}`]: () => ({ status: 200, tresc: organizacja() }),
    });
    await screen.findByRole('heading', { name: 'Nowa organizacja' });
    wypelnij();
    const formularz = screen.getByRole('form', { name: 'Dane organizacji' });
    fireEvent.submit(formularz);
    fireEvent.submit(formularz);
    const przycisk = (await screen.findByRole('button', { name: 'Zapisujemy…' })) as HTMLButtonElement;
    expect(przycisk.disabled).toBe(true);
    expect(zapisy()).toEqual([{
      trasa: 'POST /api/admin/organizacje',
      tresc: {
        nazwa: 'Gmina Przykładowa', nip: '1111111111', typ: 'samorzad', kontakt_nazwa: '', kontakt_email: '',
        informatyk_nazwa: '', informatyk_email: '', jednostki: [{ nazwa: 'Urząd Gminy', stanowiska: 3 }],
      },
    }]);
    odpowiedz({ status: 201, tresc: { id: ID } });
    await status(
      'Zapisano jako szkic. Szkic nie daje dostępu. Uzupełnij datę końca i umowę powierzenia albo włącz dostęp pokazowy.',
    );
  });

  it.each([
    [422, 'nazwa', 'Wpisz nazwę organizacji.', 'Nazwa organizacji'],
    [422, 'nip', 'Ten NIP jest nieprawidłowy.', 'NIP'],
    [409, 'nip_istnieje', 'Organizacja z tym NIP już istnieje.', 'NIP'],
    [422, 'typ', 'Wybierz typ.', 'Typ'],
    [422, 'jednostka', 'Dodaj co najmniej jedną jednostkę.', null],
    [500, 'blad_serwera', 'Nie udało się zapisać. Wpisane dane zostały. Spróbuj ponownie.', null],
  ])('odpowiedź %i %s: treść z karty, fokus na polu, dane zostają', async (kodHttp, kod, tekst, etykieta) => {
    otworz('/klienci/nowa', { 'POST /api/admin/organizacje': () => ({ status: kodHttp, tresc: { kod } }) });
    await screen.findByRole('heading', { name: 'Nowa organizacja' });
    wypelnij();
    kliknij('Dodaj organizację');
    await alarm(tekst);
    if (etykieta) {
      expect(document.activeElement).toBe(pole(etykieta));
      expect(document.getElementById(pole(etykieta).getAttribute('aria-describedby')!)!.textContent).toBe(tekst);
    }
    expect(pole('NIP').value).toBe('111-111-11-11');
    expect(pole('Jednostka 1').value).toBe('Urząd Gminy');
  });
});

describe('licencja', () => {
  it('dostęp pokazowy pokazuje stan Próbna i nigdy nie wysyła daty umowy', async () => {
    const o = organizacja();
    o.licencja = { ...o.licencja, umowa_data: '2026-01-02', wazna_od: '2026-01-01', wazna_do: '2026-12-31' };
    const { zapisy } = await klient({ [`PUT ${ADRES}/licencja`]: () => ({ status: 200, tresc: { id: ID } }) }, o);
    expect(pole('Umowa powierzenia podpisana').checked).toBe(true);
    fireEvent.click(pole('Dostęp pokazowy'));
    expect(pole('Umowa powierzenia podpisana').checked).toBe(false);
    expect((screen.getByLabelText('Stan licencji') as HTMLSelectElement).selectedOptions[0]!.textContent).toBe('Próbna');
    fireEvent.click(pole('Umowa powierzenia'));
    kliknij('Zapisz licencję');
    await status('Zapisano.');
    expect(zapisy()[0]!.tresc).toEqual({
      wersja: 1, rodzaj: 'pokazowa', wazna_od: '2026-01-01', wazna_do: '2026-12-31', umowa_data: null,
      listy: ['umowa_powierzenia'],
    });
  });

  it('listy pochodzą z bazy, a dotychczasowy wybór licencji zostaje', async () => {
    const o = organizacja();
    o.licencja = { ...o.licencja, listy: ['umowa_powierzenia'] };
    const { zapisy } = await klient({ [`PUT ${ADRES}/licencja`]: () => ({ status: 200, tresc: { id: ID } }) }, o);
    expect(pole('Umowa powierzenia').checked).toBe(true);
    fireEvent.click(pole('Regulamin usług'));
    kliknij('Zapisz licencję');
    await waitFor(() => expect(zapisy()).toHaveLength(1));
    expect(zapisy()[0]!.tresc).toMatchObject({ listy: ['umowa_powierzenia', 'regulamin_uslug'] });
  });

  it.each([
    ['pokaz_za_dlugi', 'Dostęp pokazowy może trwać najwyżej 30 dni.', 'Ważna do'],
    ['daty', 'Data końca musi być późniejsza.', 'Ważna do'],
    ['brak_umowy', 'Zaznacz, że umowa jest podpisana.', 'Umowa powierzenia podpisana'],
  ])('odmowa %s ma treść z karty przy polu', async (kod, tekst, etykieta) => {
    await klient({ [`PUT ${ADRES}/licencja`]: () => ({ status: 422, tresc: { kod } }) });
    kliknij('Zapisz licencję');
    await alarm(tekst);
    expect(document.activeElement).toBe(pole(etykieta));
  });

  it('konflikt dwóch administratorów: informacja o zmianie, a „Odśwież” wczytuje aktualne dane', async () => {
    let o = organizacja();
    const { zapisy } = await klient({
      [`PUT ${ADRES}/licencja`]: ({ wersja }: { wersja: number }) =>
        wersja === 2 ? { status: 200, tresc: {} } : { status: 409, tresc: { kod: 'konflikt_wersji' } },
    }, () => o);
    wpisz('Ważna do', '2027-01-01');
    o = organizacja({ licencja: { ...o.licencja, wersja: 2, wazna_do: '2027-06-30' } });
    kliknij('Zapisz licencję');
    await alarm('Ktoś inny zmienił te dane. Twoja zmiana nie jest zapisana. Odśwież i wprowadź ją ponownie.Odśwież');
    kliknij('Odśwież');
    await waitFor(() => expect(pole('Ważna do').value).toBe('2027-06-30'));
    expect(screen.queryByRole('alert')).toBeNull();
    kliknij('Zapisz licencję');
    await waitFor(() => expect(zapisy()).toHaveLength(2));
    expect(zapisy()[1]!.tresc).toMatchObject({ wersja: 2 });
  });
});

describe('#40: niezapisane zmiany na stronie klienta', () => {
  const KONFLIKT = { status: 409, tresc: { kod: 'konflikt_wersji' } };
  /** Ktoś inny zmienił w tym czasie i licencję, i organizację. */
  const zmieniona = () => organizacja({
    wersja: 2, kontakt_nazwa: 'Obcy Kontakt', licencja: { ...organizacja().licencja, wersja: 2, wazna_do: '2027-06-30' },
  });

  it('„Odśwież” po konflikcie w licencji zostawia zmianę w organizacji, a jej zapis nie nadpisuje cudzej', async () => {
    let o = organizacja();
    const { zapisy } = await klient({
      [`PUT ${ADRES}/licencja`]: () => KONFLIKT, [`PUT ${ADRES}`]: () => KONFLIKT,
    }, () => o);
    wpisz('Osoba kontaktowa', 'Moja Zmiana');
    wpisz('Ważna do', '2027-01-01');
    o = zmieniona();
    kliknij('Zapisz licencję');
    fireEvent.click(await screen.findByRole('button', { name: 'Odśwież' }));
    await waitFor(() => expect(pole('Ważna do').value).toBe('2027-06-30'));
    expect(pole('Osoba kontaktowa').value).toBe('Moja Zmiana');
    kliknij('Zapisz organizację');
    await screen.findByRole('button', { name: 'Odśwież' });
    expect(zapisy()[1]!.tresc).toMatchObject({ wersja: 1 });
  });

  it('„Odśwież” po konflikcie w organizacji zostawia zmianę w licencji', async () => {
    let o = organizacja();
    await klient({ [`PUT ${ADRES}`]: () => KONFLIKT }, () => o);
    wpisz('Osoba kontaktowa', 'Moja Zmiana');
    wpisz('Ważna do', '2027-01-01');
    o = zmieniona();
    kliknij('Zapisz organizację');
    fireEvent.click(await screen.findByRole('button', { name: 'Odśwież' }));
    await waitFor(() => expect(pole('Osoba kontaktowa').value).toBe('Obcy Kontakt'));
    expect(pole('Ważna do').value).toBe('2027-01-01');
  });

  it('awaria odczytu po „Odśwież” nie kasuje wpisanej treści, a ponowienie wczytuje dane', async () => {
    let o = organizacja();
    let dziala = true;
    await klient({
      [`GET ${ADRES}`]: () => (dziala ? { status: 200, tresc: o } : { status: 500, tresc: {} }),
      [`PUT ${ADRES}/licencja`]: () => KONFLIKT,
    });
    wpisz('Ważna do', '2027-01-01');
    o = zmieniona();
    dziala = false;
    kliknij('Zapisz licencję');
    fireEvent.click(await screen.findByRole('button', { name: 'Odśwież' }));
    await alarm(BLAD_ODCZYTU);
    expect(pole('Ważna do').value).toBe('2027-01-01');
    dziala = true;
    kliknij('Spróbuj ponownie');
    await waitFor(() => expect(pole('Ważna do').value).toBe('2027-06-30'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('udany zapis i awaria odczytu: zostają sukces, dane i pola innych formularzy, a odczyt można ponowić', async () => {
    let o = organizacja();
    let dziala = true;
    const { zapisy } = await klient({
      [`GET ${ADRES}`]: () => (dziala ? { status: 200, tresc: o } : { status: 500, tresc: {} }),
      [`PUT ${ADRES}`]: () => {
        o = organizacja({ wersja: o.wersja + 1, kontakt_nazwa: 'Nowy Kontakt' });
        return { status: 200, tresc: { id: ID } };
      },
    });
    wpisz('Ważna do', '2027-01-01');
    wpisz('E-mail osoby', 'ewa.probna@gmina.example');
    wpisz('Osoba kontaktowa', 'Nowy Kontakt');
    dziala = false;
    kliknij('Zapisz organizację');
    await status('Zapisano.');
    await alarm(BLAD_ODCZYTU);
    const zostaje = () => {
      expect(screen.getByRole('heading', { level: 1, name: 'Gmina Przykładowa' })).toBeTruthy();
      expect([pole('Ważna do').value, pole('E-mail osoby').value, pole('Osoba kontaktowa').value]).toEqual([
        '2027-01-01', 'ewa.probna@gmina.example', 'Nowy Kontakt',
      ]);
    };
    zostaje();
    // Zapisany formularz czeka na nowe dane, więc nic wpisanego w nim nie zginie po ponowieniu.
    expect(pole('Osoba kontaktowa').closest('fieldset[disabled]')).not.toBeNull();
    expect(pole('Ważna do').closest('fieldset[disabled]')).toBeNull();

    dziala = true;
    kliknij('Spróbuj ponownie');
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    await status('Zapisano.');
    zostaje();
    expect(pole('Osoba kontaktowa').closest('fieldset[disabled]')).toBeNull();
    kliknij('Zapisz organizację');
    await waitFor(() => expect(zapisy()).toHaveLength(2));
    expect(zapisy()[1]!.tresc).toMatchObject({ wersja: 2 });
  });
});

describe('osoby', () => {
  const dodaj = () => {
    wpisz('Imię i nazwisko', 'Ewa Próbna');
    wpisz('E-mail osoby', 'ewa.probna@gmina.example');
    kliknij('Nadaj dostęp');
  };

  it.each([
    ['wyslane', 'Wysłaliśmy zaproszenie na ewa.probna@gmina.example.'],
    ['blad', 'Osoba jest na liście, ale zaproszenie nie wyszło. Wyślij je ponownie.'],
  ])('zaproszenie %s ma treść z karty', async (zaproszenie, tekst) => {
    await klient({ 'POST /api/admin/osoby': () => ({ status: 200, tresc: { zaproszenie } }) });
    dodaj();
    await status(tekst);
    expect(pole('E-mail osoby').value).toBe('');
  });

  it.each([
    [{ kod: 'brak_stanowisk' }, 'Brak wolnych stanowisk. Cofnij komuś dostęp albo zwiększ licencję.'],
    [{ kod: 'osoba_istnieje' }, 'Ta osoba jest już na liście.'],
    [{ kod: 'osoba_w_innej_organizacji', szczegoly: 'Firma B' }, 'Ta osoba jest już na liście organizacji Firma B.'],
  ])('odmowa %j ma treść z karty, a wpisane dane zostają', async (tresc, tekst) => {
    await klient({ 'POST /api/admin/osoby': () => ({ status: 409, tresc }) });
    dodaj();
    await alarm(tekst);
    expect(pole('E-mail osoby').value).toBe('ewa.probna@gmina.example');
  });

  it('„Cofnij” wymaga potwierdzenia w oknie, a Anuluj nic nie wysyła', async () => {
    const osoba = '/api/admin/osoby/00000000-0000-4000-8000-000000000021';
    const { zapisy } = await klient({ [`POST ${osoba}/cofnij`]: () => ({ status: 200, tresc: {} }) });
    kliknij('Cofnij: Jan Testowy');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Anuluj' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(zapisy()).toEqual([]);
    kliknij('Cofnij: Jan Testowy');
    kliknij('Cofnij dostęp');
    await status('Zapisano.');
    expect(zapisy()).toEqual([{ trasa: `POST ${osoba}/cofnij`, tresc: undefined }]);
  });

  it('niewysłane i wygasłe zaproszenie widać w tabeli razem z ponowieniem', async () => {
    const [osoba] = organizacja().osoby;
    const zaproszona = (nr: number, wysylka: 'blad' | 'wyslane', wazne_do: string) => ({
      ...osoba!, id: `${nr}`, imie_nazwisko: `Osoba ${nr}`, stan: 'zaproszona' as const, zaproszenie: { wysylka, wazne_do },
    });
    await klient({}, organizacja({
      osoby: [zaproszona(1, 'blad', '2999-01-01'), zaproszona(2, 'wyslane', '2020-01-01'), zaproszona(3, 'wyslane', '2999-01-01')],
    }));
    const komorki = screen.getAllByRole('button', { name: /^Wyślij ponownie/ }).map((p) => p.closest('td')!.firstChild!.textContent);
    expect(komorki).toEqual(['Zaproszenie nie wyszło', 'Zaproszenie wygasło', 'Czeka na rejestrację']);
  });
});

it('mniej stanowisk niż osób: treść z karty przy jednostkach', async () => {
  const { zapisy } = await klient({ [`PUT ${ADRES}`]: () => ({ status: 409, tresc: { kod: 'osob_wiecej_niz_stanowisk' } }) });
  wpisz('Stanowiska, jednostka 1', '1');
  kliknij('Zapisz organizację');
  await alarm('Osób jest więcej niż stanowisk. Najpierw cofnij komuś dostęp.');
  expect(zapisy()[0]!.tresc).toMatchObject({
    wersja: 1, jednostki: [{ id: '00000000-0000-4000-8000-000000000011', nazwa: 'Urząd Gminy', stanowiska: 1 }],
  });
});

it('blokada bez powodu: treść z karty w oknie', async () => {
  await klient({ [`POST ${ADRES}/blokada`]: () => ({ status: 422, tresc: { kod: 'powod' } }) });
  kliknij('Zablokuj');
  const okno = screen.getByRole('dialog');
  fireEvent.submit(okno.querySelector('form')!);
  await waitFor(() => expect(within(okno).getByRole('alert').textContent).toBe('Wpisz powód.'));
});

it('ostatniego administratora nie można wyłączyć: odmowa zostaje w oknie, a rola na liście', async () => {
  const konto: KontoIskt = {
    id: ID, imie_nazwisko: 'Adam Przykładny', email: 'adam@iskt.example', role: ['administrator'], potwierdzone: true,
  };
  const { zapisy } = otworz('/konta', {
    'GET /api/admin/konta': () => ({ status: 200, tresc: [konto] }),
    [`PUT /api/admin/konta/${ID}`]: () => ({ status: 409, tresc: { kod: 'ostatni_administrator' } }),
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Zmień: Adam Przykładny' }));
  const okno = within(screen.getByRole('dialog'));
  fireEvent.click(okno.getByLabelText('Administrator'));
  fireEvent.click(okno.getByRole('button', { name: 'Zapisz' }));
  await waitFor(() => expect(okno.getByRole('alert').textContent).toBe('Ostatniego administratora nie można wyłączyć.'));
  expect(zapisy()[0]!.tresc).toEqual({ imie_nazwisko: 'Adam Przykładny', role: [] });
});

it('W-06/K7: administrator wyłącza zatwierdzanie własnych szkiców', async () => {
  let wlasne_szkice = true;
  const { zapisy } = otworz('/konta', {
    'GET /api/admin/konta': () => ({ status: 200, tresc: [] }),
    'GET /api/admin/ustawienia': () => ({ status: 200, tresc: { wlasne_szkice } }),
    'PUT /api/admin/ustawienia': (t: { wlasne_szkice: boolean }) => {
      ({ wlasne_szkice } = t);
      return { status: 200, tresc: t };
    },
  });
  fireEvent.click(await screen.findByLabelText('Autor może zatwierdzić własny szkic'));
  await status('Zapisano.');
  expect(zapisy()[0]!.tresc).toEqual({ wlasne_szkice: false });
  expect(pole('Autor może zatwierdzić własny szkic').checked).toBe(false);
});

describe('dziennik', () => {
  it('W-05/K6: wpis ma autora, czas polski i obie wartości', async () => {
    otworz('/dziennik', {
      'GET /api/admin/dziennik?': () => ({
        status: 200,
        tresc: {
          dalej: null,
          wpisy: [{
            id: '1', kiedy: '2026-12-27T10:00:00.000Z', kto: 'Adam Przykładny', zdarzenie: 'jednostka.zapis',
            organizacja: 'Gmina', obiekt: 'Urząd', przed: { nazwa: 'Urząd', stanowiska: 3 }, po: { nazwa: 'Urząd', stanowiska: 5 },
          }],
        },
      }),
    });
    const wiersz = (await screen.findByText('Zapis jednostki')).closest('tr')!;
    expect([...wiersz.cells].map((k) => k.textContent)).toEqual([
      '27.12.2026, 11:00:00', 'Adam Przykładny', 'Zapis jednostki', 'Gmina, Urząd', 'stanowiska: 3 → 5',
    ]);
  });

  it('zmiany: tylko różnice, daty i słowa po polsku, nazwy dosłownie', () => {
    const po = { rodzaj: 'pokazowa', wazna_do: '2027-01-09', listy: ['umowa_powierzenia'] };
    expect(zmiany({ rodzaj: 'szkic', wazna_do: null, listy: [] }, po, { umowa_powierzenia: 'Umowa powierzenia' })).toEqual([
      'stan licencji: Szkic → Próbna', 'ważna do: brak → 09.01.2027', 'listy: brak → Umowa powierzenia',
    ]);
    expect(zmiany(null, { nazwa: 'firma', stanowiska: 3 })).toEqual(['nazwa: firma', 'stanowiska: 3']);
  });
});
