// @vitest-environment happy-dom
/** Formularz, strony z linków i „Powiadom mnie” na koncie (W-24). Zbudowany HTML: zbudowane.test.ts. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pamiecSesji } from '../konto/api.ts';
import { bladZapisu, uruchomLink, uruchomZapis } from './formularz.ts';
import { uruchomZapisNaKoncie } from './konto.ts';

const fetchAtrapa = vi.fn<typeof fetch>();
const odpowiada = (status: number, tresc: object) =>
  fetchAtrapa.mockImplementation(async () => Response.json(tresc, { status }));
const wyslane = () =>
  fetchAtrapa.mock.calls.map(([sciezka, o]) => [o!.method, sciezka, o!.body ? (JSON.parse(o!.body as string) as unknown) : undefined]);
const e = <E extends HTMLElement = HTMLInputElement>(s: string) => document.querySelector<E>(s)!;
const tekst = (s: string) => e(s).textContent;
const wyslijFormularz = async () => {
  e('form').dispatchEvent(new Event('submit', { cancelable: true }));
  await new Promise((ok) => setTimeout(ok, 5));
};

beforeEach(() => {
  vi.stubGlobal('fetch', fetchAtrapa);
  location.hash = '';
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchAtrapa.mockReset();
  sessionStorage.clear();
});

describe('formularz', () => {
  beforeEach(() => {
    document.body.innerHTML = `<form hidden data-strona="/umowa-powierzenia-rodo">
      <div class="pole"><input id="email" name="email" /></div>
      <div class="pole"><input id="organizacja" name="organizacja" /></div>
      <div class="pole"><select id="miejsce" name="miejsce"><option value="">Wybierz</option><option value="urzad">U</option></select></div>
      <div class="wybor"><input id="prezentacja" name="prezentacja" type="checkbox" /></div>
      <p id="blad" role="alert"></p><button type="submit">Zapisz się na listę</button></form>
      <p id="wynik" role="status" tabindex="-1"></p>`;
    uruchomZapis();
  });

  it('błędy mają treść z karty, stoją przy polu z fokusem i nic nie wysyłają', async () => {
    const blad = async (pole: string, komunikat: string) => {
      await wyslijFormularz();
      expect(tekst('#blad')).toBe(komunikat);
      expect(document.activeElement).toBe(e(`#${pole}`));
      expect(e(`#${pole}`).getAttribute('aria-describedby')).toBe('blad');
    };
    e('#email').value = 'bez-malpy';
    await blad('email', 'Wpisz poprawny e-mail.');
    e('#email').value = 'jan@zapis.example';
    e('#organizacja').value = 'x'.repeat(201);
    await blad('organizacja', 'Nazwa organizacji może mieć najwyżej 200 znaków.');
    e('#organizacja').value = '';
    await blad('miejsce', 'Wybierz, gdzie użyjesz Redacty.');
    expect(fetchAtrapa).not.toHaveBeenCalled();
    expect(bladZapisu({ email: 'jan@zapis.example', organizacja: 'x'.repeat(200), miejsce: 'iod' })).toBeUndefined();
  });

  const wypelnij = () => {
    e('#email').value = ' jan@zapis.example ';
    e('#miejsce').value = 'urzad';
    e('#prezentacja').checked = true;
  };

  it('wysyła dane ze ścieżką strony, a wynik zastępuje formularz i dostaje fokus', async () => {
    wypelnij();
    odpowiada(200, { stan: 'link_wyslany' });
    e('form').dispatchEvent(new Event('submit', { cancelable: true }));
    expect([tekst('button'), e('button').disabled]).toEqual(['Zapisujemy…', true]);
    await vi.waitFor(() => expect(tekst('#wynik')).toBe('Sprawdź pocztę i potwierdź zapis. Link działa 7 dni.'));
    expect(e('form').hidden).toBe(true);
    expect(document.activeElement).toBe(e('#wynik'));
    expect(wyslane()).toEqual([['POST', '/api/zapisy', {
      email: 'jan@zapis.example', organizacja: null, miejsce: 'urzad', prezentacja: true, strona: '/umowa-powierzenia-rodo',
    }]]);
  });

  it.each([
    [500, 'blad_serwera', 'Nie udało się zapisać. Wpisane dane zostały. Spróbuj ponownie za chwilę.'],
    [429, 'za_duzo_prob', 'Za dużo prób. Spróbuj ponownie za 15 minut.'],
    [422, 'email', 'Wpisz poprawny e-mail.'],
  ])('%i %s zostawia wpisane dane', async (status, kod, komunikat) => {
    wypelnij();
    odpowiada(status, { kod });
    await wyslijFormularz();
    await vi.waitFor(() => expect(tekst('#blad')).toBe(komunikat));
    expect([e('#email').value, e('#miejsce').value, e('form').hidden, e('button').disabled]).toEqual([
      ' jan@zapis.example ', 'urzad', false, false,
    ]);
  });
});

describe('strony z linków', () => {
  const otworz = (rodzaj: 'potwierdz' | 'wypisz', hash: string) => {
    location.hash = hash;
    document.body.innerHTML = `<form hidden><p id="blad" role="alert"></p><button type="submit">x</button>
      <a id="ponownie" hidden></a></form><p id="wynik" role="status" tabindex="-1"></p>`;
    uruchomLink(rodzaj);
  };

  it.each([
    ['potwierdz', '#token=abc', { token: 'abc' }, 'Jesteś na liście. Napiszemy, gdy Redacta będzie gotowa.'],
    ['wypisz', '#id=i1&token=abc', { id: 'i1', token: 'abc' }, 'Nie ma Cię już na liście. Usunęliśmy Twoje dane.'],
  ] as const)('K3: %s niczego nie wysyła przed kliknięciem', async (rodzaj, hash, tresc, wynik) => {
    otworz(rodzaj, hash);
    odpowiada(200, {});
    await new Promise((ok) => setTimeout(ok, 20));
    expect(fetchAtrapa).not.toHaveBeenCalled();
    expect(tekst('#blad')).toBe('');
    await wyslijFormularz();
    await vi.waitFor(() => expect(tekst('#wynik')).toBe(wynik));
    expect(wyslane()).toEqual([['POST', `/api/zapisy/${rodzaj}`, tresc]]);
    expect(document.activeElement).toBe(e('#wynik'));
  });

  it('stary link i adres bez tokenu prowadzą do formularza, a awaria i limit pozwalają spróbować ponownie', async () => {
    const stan = () => [tekst('#blad'), e('#ponownie').hidden];
    otworz('potwierdz', '');
    expect(stan()).toEqual(['Link wygasł. Zapisz się jeszcze raz.', false]);
    otworz('wypisz', '#token=abc');
    await wyslijFormularz();
    expect(stan()).toEqual(['Link wygasł. Zapisz się jeszcze raz.', false]);
    expect(fetchAtrapa).not.toHaveBeenCalled();

    otworz('potwierdz', '#token=abc');
    for (const [status, komunikat, bezOdnosnika] of [
      [400, 'Link wygasł. Zapisz się jeszcze raz.', false],
      [500, 'Nie udało się połączyć z serwisem. Spróbuj ponownie za chwilę.', true],
      [429, 'Za dużo prób. Spróbuj ponownie za 15 minut.', true],
    ] as const) {
      odpowiada(status, { kod: 'x' });
      await wyslijFormularz();
      await vi.waitFor(() => expect(stan()).toEqual([komunikat, bezOdnosnika]));
    }
  });
});

describe('konto (K6, K8)', () => {
  const EMAIL = 'maria@zapis.example';
  const bezSesji = vi.fn();
  const uruchom = async (demo: boolean, zapisany: boolean | number) => {
    bezSesji.mockClear();
    pamiecSesji.zapisz({ token: 'x', token_odnowienia: 'y' });
    document.body.innerHTML = `<main id="tresc" tabindex="-1"><div id="dane-konta"><div id="zapis-po-usunieciu" hidden>
      <p id="zapis-zostaje">Zostanie</p><input id="wypisz-tez" type="checkbox" /></div></div>
      <aside><div id="lista-oczekujacych" hidden><p id="stan-zapisu" role="status" tabindex="-1"></p><p id="blad-zapisu" role="alert"></p>
      <button id="powiadom">Powiadom mnie</button><button id="wypisz" hidden>Wypisz mnie</button>
      <button id="ponow-zapis" hidden>Spróbuj ponownie</button></div></aside></main>`;
    if (typeof zapisany === 'number') odpowiada(zapisany, { kod: 'x' });
    else odpowiada(200, { zapisany });
    await uruchomZapisNaKoncie({ demo, email: EMAIL, bezSesji });
    fetchAtrapa.mockClear();
  };
  const widac = () => ({
    blok: !e('#lista-oczekujacych').hidden, powiadom: !e('#powiadom').hidden, wypisz: !e('#wypisz').hidden,
    stan: tekst('#stan-zapisu'), przyUsuwaniu: !e('#zapis-po-usunieciu').hidden,
  });
  const NIEZAPISANA = { blok: true, powiadom: true, wypisz: false, stan: '', przyUsuwaniu: false };
  const ZAPISANA = { blok: true, powiadom: false, wypisz: true, stan: `Napiszemy na ${EMAIL}`, przyUsuwaniu: true };

  it('„Powiadom mnie” zmienia się w „Napiszemy na” i adres, a „Wypisz mnie” cofa zapis', async () => {
    await uruchom(true, false);
    expect(widac()).toEqual(NIEZAPISANA);
    odpowiada(200, { zapisany: true });
    e('#powiadom').click();
    e('#powiadom').click();
    await vi.waitFor(() => expect(widac()).toEqual(ZAPISANA));
    expect(document.activeElement).toBe(e('#stan-zapisu'));
    expect(wyslane()).toEqual([['POST', '/api/zapisy/moje', { strona: 'konto' }]]);

    e('#wypisz-tez').checked = true;
    odpowiada(200, { zapisany: false });
    e('#wypisz').click();
    await vi.waitFor(() => expect(widac()).toEqual({ ...NIEZAPISANA, stan: 'Nie ma Cię już na liście oczekujących.' }));
    expect(e('#wypisz-tez').checked).toBe(false);
    expect(wyslane().at(-1)).toEqual(['DELETE', '/api/zapisy/moje', undefined]);
  });

  it('poza demo zapisana osoba może się wypisać przy danych konta, a niezapisana nie widzi nic', async () => {
    await uruchom(false, true);
    expect(widac()).toEqual(ZAPISANA);
    expect(e('#dane-konta').contains(e('#lista-oczekujacych'))).toBe(true);
    await uruchom(false, false);
    expect(widac().blok).toBe(false);
  });

  it.each([true, false])('nieudany odczyt (demo: %s) to nie brak zapisu: jest komunikat, ponowienie i wypisanie przy usuwaniu', async (demo) => {
    await uruchom(demo, 500);
    expect(widac()).toEqual({ blok: true, powiadom: false, wypisz: false, stan: '', przyUsuwaniu: true });
    expect(tekst('#blad-zapisu')).toBe('Nie udało się połączyć z serwisem. Spróbuj ponownie za chwilę.');
    expect([e('#ponow-zapis').hidden, e('#zapis-zostaje').hidden]).toEqual([false, true]);
    e('#ponow-zapis').click();
    await vi.waitFor(() => expect(tekst('#blad-zapisu')).not.toBe(''));
    expect(e('#ponow-zapis').hidden).toBe(false);

    odpowiada(200, { zapisany: true });
    e('#ponow-zapis').click();
    await vi.waitFor(() => expect(widac()).toEqual(ZAPISANA));
    expect([tekst('#blad-zapisu'), e('#ponow-zapis').hidden, e('#zapis-zostaje').hidden]).toEqual(['', true, false]);
    expect(document.activeElement).toBe(e('#stan-zapisu'));
  });

  it('ponowiony odczyt bez zapisu poza demo chowa blok, a fokus nie ginie', async () => {
    await uruchom(false, 500);
    odpowiada(200, { zapisany: false });
    e('#ponow-zapis').click();
    await vi.waitFor(() => expect(widac()).toEqual({ ...NIEZAPISANA, blok: false, powiadom: false }));
    expect(document.activeElement).toBe(e('#tresc'));
  });

  it('koniec sesji przy odczycie prowadzi do logowania', async () => {
    await uruchom(false, 401);
    expect(bezSesji).toHaveBeenCalledOnce();
    expect(widac().blok).toBe(false);
  });

  it('awaria zostawia przycisk i komunikat, a koniec sesji prowadzi do logowania', async () => {
    await uruchom(true, false);
    odpowiada(500, { kod: 'blad_serwera' });
    e('#powiadom').click();
    await vi.waitFor(() => expect(tekst('#blad-zapisu')).toBe('Nie udało się połączyć z serwisem. Spróbuj ponownie za chwilę.'));
    expect([tekst('#powiadom'), widac()]).toEqual(['Powiadom mnie', NIEZAPISANA]);
    odpowiada(401, { kod: 'brak_sesji' });
    e('#powiadom').click();
    await vi.waitFor(() => expect(bezSesji).toHaveBeenCalledOnce());
  });
});
