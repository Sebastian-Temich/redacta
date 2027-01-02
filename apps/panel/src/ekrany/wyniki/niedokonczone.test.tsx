// @vitest-environment happy-dom
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import umowaDwaBraki from '../../../../../packages/silnik/dane/umowa-przykladowa-2-dwa-braki.json';
import { plikDocx, stopka, zdanie } from '../../odczyt/plikTestowy.ts';
import {
  alarm, idz, kliknij, kliknijGotowy, naglowek, otworz, posprzataj, sprawdzUmowe, udawaneApi, uprawnienia, WYNIK, zalogowany,
  type UdawaneApi,
} from '../../testy.tsx';

let api: UdawaneApi;
beforeEach(() => {
  api = udawaneApi();
  zalogowany(api);
});
afterEach(posprzataj);

const pakiet = (...akapity: string[]) =>
  plikDocx([...umowaDwaBraki.tekst.split('\n'), ...akapity].map(zdanie).join(''), { 'word/footer1.xml': stopka('Wersja [numer]') });
const przejdz = (numer: number) => `Pokaż w dokumencie: niedokończone miejsce ${numer}`;
const sekcja = (ile: number) => screen.getByRole('region', { name: `Niedokończone miejsca: ${ile}` });
const zaznaczenia = () => [...document.querySelectorAll('mark')].map((m) => m.textContent);

describe('niedokończone miejsca na ekranie wyniku (W-27)', () => {
  it('są pod wynikami, a przycisk przechodzi do właściwego miejsca w Wordzie', async () => {
    const { word } = otworz({ pakiet: pakiet('Od [data] do [data].') });
    await sprawdzUmowe();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Umowa powierzenia', 'Przegląd RODO i AI Act', 'Niedokończone miejsca: 3',
    ]);
    const lista = within(sekcja(3));
    expect(lista.getByText('Uzupełnij je przed podpisaniem.')).toBeTruthy();
    expect(zaznaczenia()).toEqual(['[data]', '[data]', '[numer]']);
    // Do stopki panel nie przejdzie, więc nie ma przy niej przycisku.
    expect(lista.getAllByRole('button')).toHaveLength(2);
    kliknij(przejdz(2));
    await waitFor(() => expect(word.zaznaczenie).toBe('[data]'));
    expect(word.kursor.znak).toBe('Od [data] do '.length);
  });

  it('zmieniony tekst daje komunikat z karty, a inny błąd Worda nie mówi o zmianie', async () => {
    const { word } = otworz({ pakiet: pakiet('Od [data] do jutra.') });
    await sprawdzUmowe();
    word.akapity = word.akapity.map((a) => a.replace('[data]', 'dziś'));
    kliknij(przejdz(1));
    await alarm('Tekst się zmienił. Sprawdź dokument ponownie.');
    word.bledy.przejdzDoMiejsca = new Error('x');
    await kliknijGotowy(przejdz(1));
    await alarm('Nie udało się przejść do tego miejsca. Mogło się zmienić po sprawdzeniu.');
  });

  it('wiele miejsc: najpierw 5, a reszta na życzenie, z fokusem na przycisku', async () => {
    otworz({ pakiet: pakiet(...Array.from({ length: 7 }, (_, i) => `Pozycja ${i}: ____`)) });
    await sprawdzUmowe();
    expect(zaznaczenia()).toHaveLength(5);
    const wszystkie = screen.getByRole('button', { name: /^Pokaż wszystkie ?: niedokończone miejsca$/ });
    act(() => {
      wszystkie.focus();
      wszystkie.click();
    });
    expect(zaznaczenia()).toHaveLength(8);
    expect(document.activeElement).toBe(wszystkie);
    await idz('#/raport');
    await idz('#/wyniki');
    await naglowek(WYNIK);
    expect(zaznaczenia(), 'zostają rozwinięte po powrocie').toHaveLength(8);
  });

  it('bez miejsc nie ma sekcji, a linia na podpis nim nie jest', async () => {
    otworz({ pakiet: plikDocx([...umowaDwaBraki.tekst.split('\n'), '____________', '(podpis Administratora)'].map(zdanie).join('')) });
    await sprawdzUmowe();
    expect(screen.queryByText(/iedokończone miejsca/)).toBeNull();
  });

  it('działa po wygaśnięciu licencji', async () => {
    api.dostep.tresc = uprawnienia('wygasla', { wazna_do: '2026-11-30' });
    otworz({ pakiet: pakiet() });
    await naglowek('Licencja wygasła 30 listopada 2026');
    kliknij('Pokaż same braki');
    await sprawdzUmowe();
    expect(sekcja(1)).toBeTruthy();
  });
});
