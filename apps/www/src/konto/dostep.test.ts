// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DaneKonta, StanProsby } from '@redacta/kontrakt';
import { pamiecSesji } from './api.ts';
import { drogiDoDostepu, najpierwWybor, opisKonta, tytulKonta, widokKonta, wyslijWybor } from './dostep.ts';
import { uruchomFormularz } from './formularz.ts';
import { KOMUNIKATY_DOSTEPU } from './komunikaty.ts';
import { bladProsby, bladZgod } from './walidacja.ts';

const opis = (stan: string) => opisKonta({ dostep: { stan } as DaneKonta['dostep'] });
const BRAK = 'E-mail jest potwierdzony. Twoje konto nie jest jeszcze przypisane do licencji organizacji.';
const PO_PROSBIE = 'ISKT potwierdzi prośbę z Twoją organizacją i wyśle Ci wiadomość.';

const puste = { listy: [], wazna_do: null, pelny_dostep_do: null, organizacja: null, jednostka: null };
const czeka: DaneKonta['dostep'] = { ...puste, stan: 'czeka', plan: null };
const demo: DaneKonta['dostep'] = { ...puste, stan: 'probna', plan: 'demo', demo: { wykorzystane: 2, limit: 5 } };
const prosba = (stan: StanProsby['stan']): StanProsby => ({
  organizacja: 'Gmina Wzorcowa', rodzaj: 'samorzad', nip: null, stan, zlozono: '2026-12-30T10:00:00Z',
});

it('W-17: „Masz dostęp” widać tylko przy działającym dostępie', () => {
  for (const stan of ['aktywna', 'zalegla_platnosc', 'probna']) expect(opis(stan), stan).toBe('Masz dostęp do Redacty w Wordzie.');
  for (const stan of ['wygasla', 'zablokowana']) expect(opis(stan), stan).toBe('');
});

it('konto bez dostępu i po cofnięciu ma dotychczasowe wyjaśnienie', () => {
  for (const stan of ['czeka', 'cofniety']) expect(opis(stan), stan).toBe(BRAK);
});

describe('konto po wyborze dostępu (W-22)', () => {
  it('demo pokazuje plan i licznik, a prośba w toku zostaje (R8)', () => {
    expect(widokKonta({ dostep: demo })).toEqual({
      widok: 'demo', dostep: 'Tryb demo', organizacja: null, sprawdzenia: 'Wykorzystano 2 z 5',
    });
    expect(tytulKonta({ dostep: demo, prosba: null })).toBe('Twoje konto');
    expect(opisKonta({ dostep: demo, prosba: null })).toBe('Tryb demo jest włączony.');
    expect(opisKonta({ dostep: demo, prosba: prosba('czeka') })).toBe(`Tryb demo jest włączony. ${PO_PROSBIE}`);
  });

  it('po prośbie konto czeka na dostęp, a po odrzuceniu ma tekst z W-23/K4', () => {
    const wyslana = { dostep: czeka, prosba: prosba('czeka') };
    expect([tytulKonta(wyslana), opisKonta(wyslana)]).toEqual(['Konto czeka na dostęp', PO_PROSBIE]);
    const odrzucona = { dostep: czeka, prosba: prosba('odrzucona') };
    expect([tytulKonta(odrzucona), opisKonta(odrzucona)]).toEqual([
      'Twoje konto', 'Nie potwierdziliśmy dostępu przez organizację.',
    ]);
  });

  it('K1, R9: wybór widzi tylko konto bez dostępu i bez wyboru', () => {
    const nowe = { dostep: czeka, wybor_dostepu: true, prosba: null };
    expect(najpierwWybor(nowe, '')).toBe(true);
    for (const hash of ['#konto', '#demo-wykorzystane']) expect(najpierwWybor(nowe, hash), hash).toBe(false);
    for (const inne of [{ prosba: prosba('czeka') }, { prosba: prosba('odrzucona') }, { wybor_dostepu: false }]) {
      expect(najpierwWybor({ ...nowe, ...inne }, ''), JSON.stringify(inne)).toBe(false);
    }
    expect(najpierwWybor({ dostep: czeka }, ''), 'odpowiedź starszego API').toBe(false);
  });

  it('demo wykorzystane na usuniętym koncie ma wyjaśnienie (E-004)', () => {
    const konto = { dostep: czeka, wybor_dostepu: true, prosba: null };
    expect(opisKonta(konto, '#demo-wykorzystane')).toBe(
      'Tryb demo był już włączony na koncie z tym adresem e-mail. Możesz poprosić o dostęp przez organizację.',
    );
    expect(opisKonta({ dostep: demo, prosba: null }, '#demo-wykorzystane'), 'działające demo').toBe('Tryb demo jest włączony.');
  });
});

describe('drogi do dostępu na koncie bez dostępu', () => {
  const konto = { dostep: czeka, wybor_dostepu: true, prosba: null, email: 'jan@gmina.example' };
  const drogi = (zmiany: object, hash = '') => drogiDoDostepu({ ...konto, ...zmiany }, hash, 'redacta@iskt.example');

  it('demo da się wybrać, dopóki nie jest wykorzystane', () => {
    expect(drogi({})).toEqual({ prosba: undefined, demo: true });
    expect(drogi({}, '#demo-wykorzystane')).toEqual({ prosba: undefined, demo: false });
  });

  it('W-13: po cofnięciu dostępu prośba idzie wiadomością do ISKT, bez demo', () => {
    const { prosba: adres, demo: zDemo } = drogi({ dostep: { stan: 'cofniety' }, wybor_dostepu: false });
    expect(zDemo).toBe(false);
    expect(decodeURIComponent(adres!)).toBe(
      'mailto:redacta@iskt.example?subject=Prośba o dostęp do Redacty&body=Proszę o dostęp do Redacty dla konta jan@gmina.example.',
    );
  });
});

describe('formularze demo i prośby', () => {
  const fetchAtrapa = vi.fn<typeof fetch>();
  const odpowiada = (status: number, kod: string) => fetchAtrapa.mockImplementation(async () => Response.json({ kod }, { status }));
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchAtrapa);
    pamiecSesji.zapisz({ token: 'x', token_odnowienia: 'y' });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchAtrapa.mockReset();
    sessionStorage.clear();
  });

  it.each([
    [409, 'dostep_organizacji', '/konto#konto'],
    [409, 'demo_wykorzystane', '/konto#demo-wykorzystane'],
    [401, 'brak_sesji', '/logowanie'],
    [422, 'zgody', { komunikat: 'Zaznacz wszystkie zgody, aby włączyć demo.', pola: ['praca_zawodowa'] }],
    [422, 'organizacja', { komunikat: 'Wpisz nazwę organizacji.', pola: ['organizacja'] }],
    [422, 'rodzaj', { komunikat: 'Wybierz rodzaj organizacji.', pola: ['rodzaj'] }],
    [422, 'nip', { komunikat: 'NIP ma 10 cyfr. Sprawdź numer.', pola: ['nip'] }],
    [422, 'imie_nazwisko', { komunikat: 'Na koncie brakuje imienia i nazwiska. Napisz do ISKT.', pola: [] }],
    [500, 'blad_serwera', { komunikat: 'Nie udało się połączyć z serwisem. Spróbuj ponownie za chwilę.', pola: [] }],
  ])('odpowiedź %s %s: %j', async (status, kod, wynik) => {
    odpowiada(status, kod);
    expect(await wyslijWybor('/api/dostep/demo', {})).toEqual(wynik);
  });

  const wyslijFormularz = () => document.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
  const alert = () => document.querySelector('#blad')!;
  const przycisk = () => document.querySelector('button')!;
  const pole = (nazwa: string) => document.querySelector<HTMLInputElement | HTMLSelectElement>(`#${nazwa}`)!;
  const KONIEC = '<p id="blad" role="alert"></p><button type="submit">Wyślij</button></form>';

  it('brak zgody: tekst z karty, fokus na pierwszej niezaznaczonej', () => {
    const nazwy = ['praca_zawodowa', 'regulamin_demo', 'dokumenty_fikcyjne'];
    document.body.innerHTML = `<form hidden>${nazwy
      .map((z) => `<div class="wybor"><input type="checkbox" id="${z}" name="${z}" /></div>`).join('')}${KONIEC}`;
    const wyslij = vi.fn(async () => undefined);
    uruchomFormularz({ wTrakcie: '…', sprawdz: (p) => bladZgod(nazwy.filter((z) => p.has(z))), wyslij });
    (pole('praca_zawodowa') as HTMLInputElement).checked = true;
    wyslijFormularz();
    expect(alert().textContent).toBe('Zaznacz wszystkie zgody, aby włączyć demo.');
    expect(document.activeElement).toBe(pole('regulamin_demo'));
    expect(wyslij).not.toHaveBeenCalled();
  });

  it('prośba: błąd przy polu z fokusem, blokada w trakcie wysyłania, a po awarii dane zostają', async () => {
    document.body.innerHTML = `<form hidden><div class="pole"><input id="organizacja" name="organizacja" /></div>
      <div class="pole"><select id="rodzaj" name="rodzaj"><option value="">Wybierz</option><option value="firma">Firma</option></select></div>
      <div class="pole"><input id="nip" name="nip" /></div>${KONIEC}`;
    uruchomFormularz({
      wTrakcie: KOMUNIKATY_DOSTEPU.wysylanie,
      sprawdz: (p) => bladProsby({ organizacja: String(p.get('organizacja')), rodzaj: String(p.get('rodzaj')), nip: String(p.get('nip')) }),
      wyslij: () => wyslijWybor('/api/dostep/prosba', {}),
    });
    const blad = async (nazwa: string, komunikat: string) => {
      wyslijFormularz();
      // Blokada podwójnego kliknięcia puszcza dopiero po zakończeniu obsługi.
      await new Promise((ok) => setTimeout(ok));
      expect(alert().textContent).toBe(komunikat);
      expect(alert().previousElementSibling).toBe(pole(nazwa).closest('.pole'));
      expect(document.activeElement).toBe(pole(nazwa));
      expect(pole(nazwa).getAttribute('aria-invalid')).toBe('true');
    };
    await blad('organizacja', 'Wpisz nazwę organizacji.');
    pole('organizacja').value = 'Firma Wzorcowa';
    await blad('rodzaj', 'Wybierz rodzaj organizacji.');
    pole('rodzaj').value = 'firma';
    pole('nip').value = '1234563219';
    await blad('nip', 'NIP ma 10 cyfr. Sprawdź numer.');
    expect(fetchAtrapa).not.toHaveBeenCalled();

    pole('nip').value = '123-456-32-18';
    odpowiada(503, 'auth_niedostepne');
    wyslijFormularz();
    expect([przycisk().textContent, przycisk().disabled, pole('rodzaj').disabled]).toEqual(['Wysyłamy prośbę…', true, true]);
    await vi.waitFor(() => expect(alert().textContent).toBe('Nie udało się połączyć z serwisem. Spróbuj ponownie za chwilę.'));
    expect([przycisk().textContent, pole('organizacja').value, pole('rodzaj').value]).toEqual(['Wyślij', 'Firma Wzorcowa', 'firma']);
    expect(document.activeElement).toBe(przycisk());
  });
});
