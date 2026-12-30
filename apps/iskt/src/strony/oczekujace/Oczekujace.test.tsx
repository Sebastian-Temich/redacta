// @vitest-environment happy-dom
import type { Oczekujacy, OrganizacjaNaLiscie } from '@redacta/kontrakt';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { czekaOd } from '../../komunikaty.ts';
import { ID, kliknij, organizacja, otworz, posprzataj, wpisz, type Trasy } from '../../testy.tsx';

afterEach(posprzataj);

const LISTA = 'GET /api/admin/oczekujace';
const KONTO = '00000000-0000-4000-8000-0000000000a1';
const JEDNOSTKA = '00000000-0000-4000-8000-000000000011';
const trasa = (czynnosc: string) => `POST /api/admin/oczekujace/${KONTO}/${czynnosc}`;
const dniTemu = (dni: number) => new Date(Date.now() - dni * 86_400_000).toISOString();

const maria: Oczekujacy = {
  konto: KONTO, imie_nazwisko: 'Maria Przykładna', email: 'maria@example.com', od: dniTemu(3), ma_demo: true,
  prosba: { organizacja: 'Gmina Wzorcowa', rodzaj: 'samorzad', nip: '1234563218', organizacja_id: null },
};
const jan: Oczekujacy = {
  konto: '00000000-0000-4000-8000-0000000000a2', imie_nazwisko: 'Jan Testowy', email: 'jan@example.com', od: dniTemu(0),
  ma_demo: false, prosba: null,
};
const klient = (id: string, nazwa: string, typ: OrganizacjaNaLiscie['typ']): OrganizacjaNaLiscie => ({
  id, nazwa, typ, jednostki: 1, stanowiska: 3, osoby: 1, stan: 'aktywna', wazna_do: null, demo: null,
});
const NOWA_ORGANIZACJA = { organizacja_id: ID, stan: 'probna', wazna_do: '2027-01-13', wyslano: true };

const menu = () => within(screen.getByRole('navigation', { name: 'Główna' }));
const pozycja = () => menu().getByRole('link', { name: /^Oczekujące/ });
const osoby = () => screen.queryAllByRole('rowheader').map((k) => k.firstChild!.textContent);
const okno = () => within(screen.getByRole('dialog'));
const status = (tekst: string) =>
  waitFor(() => expect(screen.getAllByRole('status').map((a) => a.textContent)).toContain(tekst));
const pole = (etykieta: string) => screen.getByLabelText(etykieta) as HTMLInputElement;

/** Lista żyje tak jak na serwerze: udana decyzja zabiera z niej osobę. */
async function ekran(trasy: Trasy = {}, poczatek: Oczekujacy[] = [maria, jan]) {
  const stan = { lista: poczatek };
  const wynik = otworz('/oczekujace', {
    [LISTA]: () => ({ status: 200, tresc: stan.lista }),
    'GET /api/admin/organizacje': () => ({
      status: 200,
      tresc: [klient(ID, 'Gmina Przykładowa', 'samorzad'), klient('d1', 'Anna Indywidualna', 'osoba')],
    }),
    [`GET /api/admin/organizacje/${ID}`]: () => ({ status: 200, tresc: organizacja() }),
    ...trasy,
  });
  await screen.findByRole('heading', { level: 1, name: 'Oczekujące' });
  await waitFor(() => expect(screen.queryByText('Wczytujemy…')).toBeNull());
  return { ...wynik, stan };
}
async function otworzPrzypisanie(organizacja?: string) {
  fireEvent.click(await screen.findByRole('button', { name: 'Przypisz do organizacji: Maria Przykładna' }));
  await screen.findByLabelText('Organizacja');
  if (organizacja) wpisz('Organizacja', organizacja);
}
const zatwierdz = () => fireEvent.click(okno().getByRole('button', { name: 'Przypisz do organizacji' }));

describe('W-23/K1, K8: licznik i lista', () => {
  it('menu ma liczbę i pełną nazwę dla czytnika, a lista dane i czas oczekiwania', async () => {
    await ekran();
    expect(pozycja().textContent).toBe('Oczekujące 2');
    expect(pozycja().getAttribute('aria-label')).toBe('Oczekujące, 2 osoby');
    const wiersze = screen.getAllByRole('row').slice(1).map((w) => [...(w as HTMLTableRowElement).cells].map((k) => k.textContent));
    expect(wiersze).toEqual([
      [
        'Maria Przykładnamaria@example.comMa demo', 'Gmina WzorcowaNIP 1234563218', 'Samorząd',
        `${czekaOd(maria.od).dzien}3 dni`, 'Przypisz do organizacjiOdrzuć',
      ],
      // Konto bez wyboru, także po 90 dniach od odrzucenia: nie ma prośby do odrzucenia.
      ['Jan Testowyjan@example.com', 'Bez wyboru', '', `${czekaOd(jan.od).dzien}od dzisiaj`, 'Przypisz do organizacji'],
    ]);
  });

  it('pusta lista: treść z karty, menu bez liczby', async () => {
    await ekran({}, []);
    expect(screen.getByText('Nikt nie czeka na dostęp.')).toBeTruthy();
    expect(pozycja().textContent).toBe('Oczekujące');
    expect(pozycja().getAttribute('aria-label')).toBeNull();
  });

  it('licznik widać na innych stronach i odświeża się przy zmianie strony', async () => {
    let lista = [maria];
    otworz('/', { [LISTA]: () => ({ status: 200, tresc: lista }) });
    await waitFor(() => expect(pozycja().getAttribute('aria-label')).toBe('Oczekujące, 1 osoba'));
    lista = [maria, jan];
    fireEvent.click(pozycja());
    await waitFor(() => expect(osoby()).toEqual(['Maria Przykładna', 'Jan Testowy']));
    expect(pozycja().getAttribute('aria-label')).toBe('Oczekujące, 2 osoby');
  });

  it('awaria odczytu: komunikat z ponowieniem, a po nieudanym odświeżeniu lista zostaje', async () => {
    let dziala = false;
    const { stan } = await ekran({
      [LISTA]: () => (dziala ? { status: 200, tresc: stan.lista } : { status: 500, tresc: {} }),
      [trasa('odrzuc')]: () => {
        dziala = false;
        return { status: 204 };
      },
    });
    expect(screen.getByRole('alert').textContent).toContain('Nie udało się pobrać danych.');
    expect(pozycja().textContent).toBe('Oczekujące');
    dziala = true;
    kliknij('Spróbuj ponownie');
    await waitFor(() => expect(osoby()).toHaveLength(2));
    kliknij('Odrzuć: Maria Przykładna');
    fireEvent.click(okno().getByRole('button', { name: 'Odrzuć' }));
    await status('Prośba jest odrzucona.');
    expect(screen.getByRole('alert').textContent).toContain('Nie udało się pobrać danych.');
    expect(osoby()).toHaveLength(2);
  });

  it('czas oczekiwania liczy się według dni w Polsce', () => {
    const teraz = new Date('2027-03-29T10:00:00Z');
    // 23:30 UTC to w Warszawie już następny dzień.
    expect(czekaOd('2027-03-27T23:30:00Z', teraz)).toEqual({ dzien: '28.03.2027', ile: '1 dzień' });
    expect(czekaOd('2027-03-29T00:10:00Z', teraz)).toEqual({ dzien: '29.03.2027', ile: 'od dzisiaj' });
  });
});

describe('W-23/K2: przypisanie do nowej organizacji', () => {
  it('dane z prośby są wpisane, zapis wysyła jedno żądanie, a wynik ma datę końca demo', async () => {
    let odpowiedz!: (o: { status: number; tresc: unknown }) => void;
    const { zapisy, stan } = await ekran({ [trasa('przypisz')]: () => new Promise((ok) => (odpowiedz = ok)) });
    await otworzPrzypisanie('nowa');
    expect([pole('Nazwa organizacji').value, pole('Typ').value, pole('NIP').value, pole('Stanowiska').value, pole('Rola').value]).toEqual([
      'Gmina Wzorcowa', 'samorzad', '1234563218', '3', 'uzytkownik',
    ]);
    expect([...(screen.getByLabelText('Typ') as unknown as HTMLSelectElement).options].map((o) => o.text)).toEqual(['Wybierz', 'Samorząd', 'Firma']);
    wpisz('NIP', '123-456-32-18');
    wpisz('Pierwsza jednostka', 'Urząd Gminy');
    const formularz = screen.getByRole('dialog').querySelector('form')!;
    fireEvent.submit(formularz);
    fireEvent.submit(formularz);
    expect(((await okno().findByRole('button', { name: 'Przypisujemy…' })) as HTMLButtonElement).disabled).toBe(true);
    expect(zapisy()).toEqual([{
      trasa: trasa('przypisz'),
      tresc: {
        rola: 'uzytkownik',
        nowa: { nazwa: 'Gmina Wzorcowa', typ: 'samorzad', nip: '1234563218', jednostka: 'Urząd Gminy', stanowiska: 3 },
      },
    }]);
    stan.lista = [jan];
    odpowiedz({ status: 200, tresc: NOWA_ORGANIZACJA });
    await status('Osoba ma dostęp. Organizacja ma demo do 13.01.2027.');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(osoby()).toEqual(['Jan Testowy']);
    expect(pozycja().getAttribute('aria-label')).toBe('Oczekujące, 1 osoba');
    expect(document.activeElement?.getAttribute('role')).toBe('status');
  });

  it('bez wiadomości: „Wyślij ponownie” wysyła samą wiadomość, a po awarii można spróbować jeszcze raz', async () => {
    let wyslano = false;
    const { zapisy, stan } = await ekran({
      [trasa('przypisz')]: () => ({ status: 200, tresc: { ...NOWA_ORGANIZACJA, wyslano: false } }),
      [trasa('wiadomosc')]: () => ({ status: 200, tresc: { wyslano } }),
    });
    await otworzPrzypisanie('nowa');
    stan.lista = [];
    zatwierdz();
    const komunikat = await screen.findByText('Osoba ma dostęp, ale wiadomość nie została wysłana.', { exact: false });
    expect(komunikat.textContent).toContain('maria@example.com');
    expect(document.activeElement).toBe(komunikat.closest('[role="status"]'));
    kliknij('Wyślij ponownie: Maria Przykładna');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Nie udało się wysłać wiadomości. Spróbuj ponownie.'));
    wyslano = true;
    kliknij('Wyślij ponownie: Maria Przykładna');
    await status('Wiadomość jest wysłana.');
    expect(screen.queryByText('Osoba ma dostęp, ale wiadomość nie została wysłana.', { exact: false })).toBeNull();
    expect(zapisy().map((z) => z.trasa)).toEqual([trasa('przypisz'), trasa('wiadomosc'), trasa('wiadomosc')]);
    expect(zapisy()[1]!.tresc).toBeUndefined();
  });

  it.each([
    [422, 'nazwa', 'Wpisz nazwę organizacji.', 'Nazwa organizacji'],
    [422, 'typ', 'Wybierz typ.', 'Typ'],
    [422, 'nip', 'Ten NIP jest nieprawidłowy.', 'NIP'],
    [409, 'nip_istnieje', 'Organizacja z tym NIP już istnieje.', 'NIP'],
    [422, 'jednostka', 'Dodaj co najmniej jedną jednostkę.', 'Pierwsza jednostka'],
    [422, 'stanowiska', 'Wpisz liczbę stanowisk od 1 do 10000.', 'Stanowiska'],
    [500, 'blad_serwera', 'Nie udało się zapisać. Spróbuj ponownie.', null],
    [409, 'brak_list', 'Nie ma opublikowanej listy kontrolnej, więc nowa organizacja nic by nie dostała. Najpierw opublikuj listę.', null],
  ])('odpowiedź %i %s: komunikat w oknie, wpisane dane i osoba zostają', async (kodHttp, kod, tekst, etykieta) => {
    await ekran({ [trasa('przypisz')]: () => ({ status: kodHttp, tresc: { kod } }) });
    await otworzPrzypisanie('nowa');
    wpisz('Pierwsza jednostka', 'Urząd Gminy');
    zatwierdz();
    await waitFor(() => expect(okno().getByRole('alert').textContent).toBe(tekst));
    if (etykieta) expect(document.activeElement).toBe(pole(etykieta));
    expect(pole('Pierwsza jednostka').value).toBe('Urząd Gminy');
    expect(osoby()).toHaveLength(2);
  });
});

describe('W-23/K3: przypisanie do istniejącej organizacji', () => {
  it('bez wyboru organizacji i jednostki nic nie wysyła', async () => {
    const { zapisy } = await ekran();
    await otworzPrzypisanie();
    zatwierdz();
    await waitFor(() => expect(okno().getByRole('alert').textContent).toBe('Wybierz organizację albo wpisz dane nowej.'));
    expect(document.activeElement).toBe(pole('Organizacja'));
    wpisz('Organizacja', ID);
    expect(okno().queryByRole('alert')).toBeNull();
    await screen.findByLabelText('Jednostka');
    zatwierdz();
    await waitFor(() => expect(okno().getByRole('alert').textContent).toBe('Wybierz organizację albo wpisz dane nowej.'));
    expect(document.activeElement).toBe(pole('Jednostka'));
    expect(zapisy()).toEqual([]);
  });

  it('na liście nie ma osób indywidualnych, a jednostka ma liczbę wolnych stanowisk', async () => {
    const { zapisy, stan } = await ekran({
      [trasa('przypisz')]: () => ({ status: 200, tresc: { organizacja_id: ID, stan: 'aktywna', wazna_do: '2027-12-31', wyslano: true } }),
    });
    await otworzPrzypisanie(ID);
    expect(okno().queryByRole('option', { name: 'Anna Indywidualna' })).toBeNull();
    await okno().findByRole('option', { name: 'Urząd Gminy (wolne stanowiska: 2)' });
    wpisz('Jednostka', JEDNOSTKA);
    wpisz('Rola', 'iod');
    stan.lista = [jan];
    zatwierdz();
    // R4: licencja się nie zmienia, więc komunikat nie obiecuje demo.
    await status('Osoba ma dostęp.');
    expect(zapisy()[0]!.tresc).toEqual({ rola: 'iod', jednostka_id: JEDNOSTKA });
  });

  it('brak stanowiska: treść z karty przy jednostce, osoba zostaje na liście', async () => {
    await ekran({ [trasa('przypisz')]: () => ({ status: 409, tresc: { kod: 'brak_stanowisk' } }) });
    await otworzPrzypisanie(ID);
    await screen.findByLabelText('Jednostka');
    wpisz('Jednostka', JEDNOSTKA);
    zatwierdz();
    await waitFor(() => expect(okno().getByRole('alert').textContent).toBe(
      'W tej jednostce nie ma wolnego stanowiska. Zwiększ liczbę stanowisk albo wybierz inną jednostkę.',
    ));
    expect(document.activeElement).toBe(pole('Jednostka'));
    expect(osoby()).toEqual(['Maria Przykładna', 'Jan Testowy']);
    expect(pozycja().getAttribute('aria-label')).toBe('Oczekujące, 2 osoby');
  });

  it('NIP istniejącego klienta: formularz ma go wybranego i mówi dlaczego', async () => {
    await ekran({}, [{ ...maria, prosba: { ...maria.prosba!, organizacja_id: ID } }]);
    await otworzPrzypisanie();
    expect(pole('Organizacja').value).toBe(ID);
    expect(okno().getByText('Klient z podanym NIP już istnieje, więc jest wybrany.')).toBeTruthy();
  });

  it.each([['szkic', 'Szkic'], ['wygasla', 'Wygasła'], ['zablokowana', 'Zablokowana']])(
    'E-005: licencja „%s” nie daje dostępu: ostrzeżenie ze stanem, bez „Wyślij ponownie”',
    async (stanLicencji, nazwa) => {
      const { zapisy, stan } = await ekran({
        [trasa('przypisz')]: () => ({
          status: 200, tresc: { organizacja_id: ID, stan: stanLicencji, wazna_do: null, wyslano: false },
        }),
      });
      await otworzPrzypisanie(ID);
      await screen.findByLabelText('Jednostka');
      wpisz('Jednostka', JEDNOSTKA);
      stan.lista = [jan];
      zatwierdz();
      await status(`Osoba jest przypisana, ale licencja organizacji nie daje dostępu. Stan licencji: ${nazwa}.`);
      expect(screen.queryByRole('button', { name: /^Wyślij ponownie/ })).toBeNull();
      expect(screen.queryByText('Osoba ma dostęp', { exact: false })).toBeNull();
      expect(osoby()).toEqual(['Jan Testowy']);
      expect(zapisy()).toHaveLength(1);
    },
  );
});

describe('W-23/K4: odrzucenie', () => {
  it('wymaga potwierdzenia; po nim osoba znika z listy i licznika', async () => {
    const { zapisy, stan } = await ekran({ [trasa('odrzuc')]: () => ({ status: 204 }) });
    kliknij('Odrzuć: Maria Przykładna');
    fireEvent.click(okno().getByRole('button', { name: 'Anuluj' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(zapisy()).toEqual([]);
    kliknij('Odrzuć: Maria Przykładna');
    stan.lista = [jan];
    fireEvent.click(okno().getByRole('button', { name: 'Odrzuć' }));
    await status('Prośba jest odrzucona.');
    expect(zapisy()).toEqual([{ trasa: trasa('odrzuc'), tresc: undefined }]);
    expect(osoby()).toEqual(['Jan Testowy']);
    expect(pozycja().getAttribute('aria-label')).toBe('Oczekujące, 1 osoba');
  });

  it('w trakcie widać „Odrzucamy…”, okna nie da się zamknąć, a awaria zostawia osobę na liście', async () => {
    let odpowiedz!: (o: { status: number; tresc: unknown }) => void;
    await ekran({ [trasa('odrzuc')]: () => new Promise((ok) => (odpowiedz = ok)) });
    kliknij('Odrzuć: Maria Przykładna');
    fireEvent.click(okno().getByRole('button', { name: 'Odrzuć' }));
    await okno().findByRole('button', { name: 'Odrzucamy…' });
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    await act(async () => odpowiedz({ status: 500, tresc: {} }));
    await waitFor(() => expect(okno().getByRole('alert').textContent).toBe('Nie udało się zapisać. Spróbuj ponownie.'));
    expect(osoby()).toHaveLength(2);
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

it.each([
  ['przypisz', 409, 'juz_rozpatrzona'], ['przypisz', 404, 'nie_znaleziono'],
  ['odrzuc', 409, 'juz_rozpatrzona'], ['odrzuc', 404, 'nie_znaleziono'],
])('%s, odpowiedź %i %s: okno się zamyka, lista jest odświeżona i widać informację o zmianie', async (czynnosc, kodHttp, kod) => {
  const { stan } = await ekran({ [trasa(czynnosc)]: () => ({ status: kodHttp, tresc: { kod } }) });
  if (czynnosc === 'przypisz') await otworzPrzypisanie('nowa');
  else kliknij('Odrzuć: Maria Przykładna');
  stan.lista = [jan];
  fireEvent.submit(screen.getByRole('dialog').querySelector('form')!);
  await status('Te dane zmieniły się w międzyczasie. Twoja decyzja nie jest zapisana.');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(osoby()).toEqual(['Jan Testowy']);
});

it('„Przejdź do treści” przenosi fokus, a ekran zaczyna się od góry', async () => {
  const przewin = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  otworz('/', { [LISTA]: () => ({ status: 200, tresc: [maria] }) });
  await screen.findByRole('heading', { level: 1, name: 'Panel ISKT' });
  przewin.mockClear();
  fireEvent.click(pozycja());
  await screen.findByRole('heading', { level: 1, name: 'Oczekujące' });
  expect(przewin).toHaveBeenLastCalledWith(0, 0);
  przewin.mockRestore();
  fireEvent.click(screen.getByRole('link', { name: 'Przejdź do treści' }));
  expect(document.activeElement).toBe(screen.getByRole('main'));
  expect(pozycja().getAttribute('aria-current')).toBe('page');
});
