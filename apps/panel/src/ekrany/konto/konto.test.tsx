// @vitest-environment happy-dom
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  alarm, EMAIL, idz, kliknij, kliknijGotowy, naglowek, otworz, posprzataj, status, udawaneApi, uprawnienia, wrocDoPanelu,
  zaloguj, zalogowany, type UdawaneApi,
} from '../../testy.tsx';
import { sprawdzeniaW, zmianaListy } from './teksty.ts';

const KONTO = 'GET /api/konto/panel';
const BLAD = 'Nie udało się wczytać danych konta. Spróbuj ponownie.';
const BEZ_ZMIAN = 'Od Twojego ostatniego sprawdzenia listy się nie zmieniły.';
const ZMIANA = { lista: 'umowa_powierzenia', nazwa: 'Umowa powierzenia', wersja: '2.2', punkty: 2 };
const ZMIENIONE = 'W liście „Umowa powierzenia” zmieniły się 2 punkty. Sprawdź ponownie dokumenty z wersji 2.2.';
const START = 'Co sprawdzić w tym dokumencie?';

let api: UdawaneApi;
beforeEach(() => {
  api = udawaneApi();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime('2026-12-27T09:15:00Z');
  zalogowany(api);
});
afterEach(posprzataj);

const wiersze = () =>
  Object.fromEntries([...document.querySelectorAll('dl > div')].map((w) => [...w.children].map((e) => e.textContent)));
/** Wejście z nagłówka panelu. */
async function otworzKonto() {
  const panel = otworz();
  await naglowek(START);
  const menu = within(screen.getByRole('navigation', { name: 'Główna' }));
  await idz(menu.getByRole('link', { name: 'Moje konto' }).getAttribute('href')!);
  await naglowek('Moje konto');
  return panel;
}

describe('dane konta', () => {
  it('W-13/K1: z nagłówka panelu; organizacja, jednostka, status, ważność i 12 sprawdzeń bez limitu', async () => {
    await otworzKonto();
    await screen.findByText(BEZ_ZMIAN);
    expect(wiersze()).toEqual({
      Organizacja: 'Gmina Przykładowa', Jednostka: 'Urząd Gminy', Status: 'Aktywna', 'Ważna do': '31 grudnia 2027',
      'Sprawdzenia w grudniu': '12',
    });
    expect(screen.getByText(EMAIL)).toBeTruthy();
    expect(document.activeElement).toBe(await naglowek('Moje konto'));
  });

  it('W-13/K2, W-08/R6: zmianę listy z liczbą punktów widać na starcie i w koncie, z tych samych danych', async () => {
    api.konto.zmiany = [ZMIANA];
    otworz();
    await naglowek(START);
    expect(await screen.findByText(ZMIENIONE)).toBeTruthy();
    await idz('#/konto');
    const zmiany = await screen.findByRole('region', { name: 'Zmiany w listach' });
    expect(within(zmiany).getByText(ZMIENIONE)).toBeTruthy();
    expect(screen.queryByText(BEZ_ZMIAN)).toBeNull();
  });

  it.each([[1, 'zmienił się 1 punkt.'], [2, 'zmieniły się 2 punkty.'], [5, 'zmieniło się 5 punktów.'], [22, 'zmieniły się 22 punkty.']])(
    'odmiana: %i', (punkty, tekst) => expect(zmianaListy({ ...ZMIANA, punkty })).toContain(tekst),
  );
  it.each([['2027-01', 'styczniu'], ['2026-12', 'grudniu']])('miesiąc %s', (miesiac, nazwa) =>
    expect(sprawdzeniaW(miesiac)).toBe(`Sprawdzenia w ${nazwa}`));

  it('w trakcie pobierania widać komunikat, a powrót do panelu odświeża dane', async () => {
    let pusc: (o: { status: number; tresc: unknown }) => void = () => {};
    window.location.hash = '#/konto';
    api.zamiast[KONTO] = new Promise((ok) => (pusc = ok));
    otworz();
    await status('Wczytujemy dane konta…');
    delete api.zamiast[KONTO];
    pusc({ status: 200, tresc: { ...api.konto, dostep: uprawnienia('aktywna') } });
    await waitFor(() => expect(wiersze()['Sprawdzenia w grudniu']).toBe('12'));
    api.konto.sprawdzenia = 13;
    await wrocDoPanelu();
    await waitFor(() => expect(wiersze()['Sprawdzenia w grudniu']).toBe('13'));
  });

  it('po wygaśnięciu licencji ekran działa i pokazuje stan, a start nadal mówi o wygaśnięciu', async () => {
    api.dostep.tresc = uprawnienia('wygasla', { wazna_do: '2026-11-30' });
    window.location.hash = '#/konto';
    otworz();
    await naglowek('Moje konto');
    await screen.findByText(BEZ_ZMIAN);
    expect(wiersze()).toMatchObject({ Status: 'Wygasła', 'Ważna do': '30 listopada 2026' });
    await idz('#/');
    await naglowek('Licencja wygasła 30 listopada 2026');
  });

  it('konto bez dostępu widzi „Konto czeka na dostęp”, a cofnięty dostęp zamyka otwarty ekran', async () => {
    api.dostep.tresc = uprawnienia('czeka');
    window.location.hash = '#/konto';
    otworz();
    await naglowek('Konto czeka na dostęp');
    api.dostep.tresc = uprawnienia('aktywna');
    kliknij('Sprawdź ponownie');
    await naglowek('Moje konto');
    await screen.findByText(BEZ_ZMIAN);
    api.dostep = { status: 403, tresc: { kod: 'brak_dostepu', powod: 'cofniety' } };
    await wrocDoPanelu();
    await naglowek('Dostęp wstrzymany');
    expect(localStorage.getItem('partycja-redacta-konto')).toBeNull();
  });
});

describe('bez połączenia', () => {
  it('pokazuje zapisane dane z godziną, a po powrocie internetu świeże', async () => {
    (await otworzKonto()).zamknij();
    api.polaczenie = false;
    vi.setSystemTime('2026-12-27T12:00:00Z');
    otworz();
    await naglowek('Moje konto');
    await waitFor(() => expect(screen.getByText(/^Dane z 27 grudnia 2026.* 10:15$/)).toBeTruthy());
    expect(wiersze()['Sprawdzenia w grudniu']).toBe('12');
    api.polaczenie = true;
    await act(async () => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(screen.queryByText(/^Dane z/)).toBeNull());
  });

  it('bez zapisanych danych: błąd z karty, „Spróbuj ponownie” i fokus na nagłówku po udanej próbie', async () => {
    api.zamiast[KONTO] = { status: 500, tresc: { kod: 'blad_serwera' } };
    await otworzKonto();
    await alarm(BLAD);
    expect(wiersze()).not.toHaveProperty('Sprawdzenia w grudniu');
    delete api.zamiast[KONTO];
    kliknij('Spróbuj ponownie');
    await screen.findByText(BEZ_ZMIAN);
    await waitFor(() => expect(document.activeElement?.tagName).toBe('H1'));
  });
});

describe('czynności', () => {
  it('W-13/K3: „Wyloguj” raz kończy sesję i usuwa ją z komputera; po zalogowaniu panel zaczyna od startu', async () => {
    await otworzKonto();
    await screen.findByText(BEZ_ZMIAN);
    kliknij('Wyloguj');
    screen.queryByRole('button', { name: 'Wylogowujemy…' })?.click();
    await naglowek('Zaloguj się do Redacty');
    expect(api.ile('POST /api/sesja/wyloguj')).toBe(1);
    expect(api.sesjaZyje).toBe(false);
    expect(Object.keys(localStorage)).toEqual(['partycja-redacta-urzadzenie']);
    await zaloguj();
    await naglowek(START);
  });

  it('nieudane wylogowanie nie udaje wylogowania', async () => {
    await otworzKonto();
    await screen.findByText(BEZ_ZMIAN);
    api.polaczenie = false;
    kliknij('Wyloguj');
    await alarm('Nie możemy połączyć się z Redactą. Sprawdź internet i spróbuj ponownie.');
    api.polaczenie = true;
    await kliknijGotowy('Wyloguj');
    await naglowek('Zaloguj się do Redacty');
  });

  it('„Napisz do ISKT” otwiera gotową wiadomość, a „Zmień hasło” stronę serwisu w nowej karcie', async () => {
    await otworzKonto();
    const napisz = decodeURIComponent(screen.getByRole('link', { name: 'Napisz do ISKT' }).getAttribute('href')!);
    expect(napisz).toMatch(/^mailto:redacta@iskt\.example\?subject=Zmiana licencji/);
    expect(napisz).toContain('Organizacja: Gmina Przykładowa\nJednostka: Urząd Gminy');
    const haslo = screen.getByRole('link', { name: 'Zmień hasło' });
    expect([haslo.getAttribute('href'), haslo.getAttribute('target')]).toEqual(['/haslo', '_blank']);
  });
});
