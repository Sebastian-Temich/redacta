// @vitest-environment happy-dom
/** „Dodaj komentarz” z treścią z listy (E-003). */
import type { ZapisDecyzji } from '@redacta/kontrakt';
import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import umowaDwaBraki from '../../../../packages/silnik/dane/umowa-przykladowa-2-dwa-braki.json';
import { komentarze, plikDocx, zdanie } from '../odczyt/plikTestowy.ts';
import {
  alarm, gotowy, idz, kliknij, kliknijGotowy, naglowek, otworz, posprzataj, udawaneApi, wrocDoPanelu, zalogowany, type UdawaneApi,
} from '../testy.tsx';
import { BladWorda } from '../word/interfejs.ts';
import { trescKomentarza } from './teksty.ts';

const TRESC =
  'Redacta: Prawo do audytu. Przykładowe zalecenie: dopisz prawo do audytu. Podstawa: Art. 28 ust. 3 lit. h RODO.';

let api: UdawaneApi;
beforeEach(() => {
  api = udawaneApi();
  vi.useFakeTimers({ toFake: ['Date'] });
  zalogowany(api);
});
afterEach(posprzataj);

const akapity = umowaDwaBraki.tekst.split('\n');
const plik = (inne = {}, tresc = akapity) => plikDocx(tresc.map(zdanie).join(''), inne);
const Z_KOMENTARZEM = { 'word/comments.xml': komentarze(TRESC) };
const DODANY = 'Komentarz dodany. W raporcie: do przeglądu.';
const decyzje = () => api.zapytania.filter((z) => z.trasa.startsWith('PUT ')).map((z) => z.tresc as ZapisDecyzji);

async function otworzAudyt() {
  const { word } = otworz({ pakiet: plik() });
  await naglowek('Co sprawdzić w tym dokumencie?');
  await waitFor(() => expect(screen.getByRole<HTMLInputElement>('radio', { name: /^Umowa powierzenia/ }).checked).toBe(true));
  kliknij('Sprawdź dokument');
  await naglowek('Brakuje 2 zapisów');
  await idz('#/szczegol?punkt=audyt');
  await screen.findByRole('button', { name: 'Wstaw zapis' });
  await waitFor(() => expect(api.historia).toHaveLength(1));
  return word;
}

it('E-003: treść bez podstawy pomija zdanie o niej i nie ma podwójnych kropek', () => {
  const punkt = { id: 'a', nazwa: 'Audyt', pytanie: '', podstawa: 'Art. 28 RODO.', waga: 'istotny', frazy: [] } as const;
  const tresc = (zmiany: object) => trescKomentarza({ ...punkt, frazy: [], ...zmiany });
  expect(tresc({ zalecenie: 'Dopisz audyt.' })).toBe('Redacta: Audyt. Dopisz audyt. Podstawa: Art. 28 RODO.');
  expect(tresc({ zalecenie: 'Dopisz audyt', podstawa: ' ' })).toBe('Redacta: Audyt. Dopisz audyt.');
  expect(tresc({})).toBe('Redacta: Audyt. Podstawa: Art. 28 RODO.');
});

it('ponowne sprawdzenie nie bierze komentarza Redacty za brakujący zapis, a komentarz człowieka tak', async () => {
  const word = await otworzAudyt();
  word.pobierzPakiet = () => Promise.resolve(plik(Z_KOMENTARZEM));
  await idz('#/');
  await naglowek('Co sprawdzić w tym dokumencie?');
  await kliknijGotowy('Sprawdź dokument');
  await naglowek('Brakuje 2 zapisów');

  word.pobierzPakiet = () => Promise.resolve(plik({ 'word/comments.xml': komentarze('Prawo do audytu jest w aneksie') }));
  await idz('#/');
  await naglowek('Co sprawdzić w tym dokumencie?');
  await kliknijGotowy('Sprawdź dokument');
  await naglowek('Brakuje 1 zapisu');
});

it('punkt bez wzoru też można skomentować, w miejscu kursora', async () => {
  const word = await otworzAudyt();
  await idz('#/szczegol?punkt=forma');
  await naglowek('Forma umowy');
  await kliknijGotowy('Dodaj komentarz');
  await screen.findByText(DODANY);
  await gotowy('Cofnij');
  expect(word.komentarze).toEqual([
    'Redacta: Forma umowy. Przykładowe zalecenie: dopisz formę umowy. Podstawa: Art. 28 ust. 9 RODO.',
  ]);
  expect(JSON.stringify(api.zapytania)).not.toContain('Redacta: ');
});

it('W-11/K3: „Cofnij” usuwa komentarz, a skrót dokumentu nadąża za zmianą Redacty', async () => {
  const word = await otworzAudyt();
  const skrot = api.historia[0]!.skrot;
  word.pobierzPakiet = () => Promise.resolve(plik(Z_KOMENTARZEM));
  kliknij('Dodaj komentarz');
  await screen.findByText(DODANY);
  await gotowy('Cofnij');
  expect(word.komentarze).toEqual([TRESC]);
  expect(decyzje()).toHaveLength(1);
  expect(decyzje()[0]!.skrot).toMatch(/^[0-9a-f]{64}$/);
  expect(decyzje()[0]!.skrot).not.toBe(skrot);
  await wrocDoPanelu();
  expect(screen.queryByText(/Dokument zmienił się/)).toBeNull();

  word.pobierzPakiet = () => Promise.resolve(plik());
  await kliknijGotowy('Cofnij');
  await gotowy('Dodaj komentarz');
  expect(word.komentarze).toEqual([]);
  await waitFor(() => expect(api.historia[0]!.decyzje).toEqual({}));
  expect(api.historia[0]!.skrot).toBe(skrot);
});

it('gdy tekst zmienił też użytkownik, skrót zostaje dawny, a panel proponuje ponowne sprawdzenie', async () => {
  const word = await otworzAudyt();
  word.pobierzPakiet = () => Promise.resolve(plik(Z_KOMENTARZEM, [...akapity, 'Nowe zdanie.']));
  kliknij('Dodaj komentarz');
  await screen.findByText(DODANY);
  await gotowy('Cofnij');
  expect(decyzje()).toEqual([{ numer: 1, decyzja: 'komentarz' }]);
  await idz('#/wyniki');
  await screen.findByText(/^Dokument zmienił się po sprawdzeniu/);
});

it('W-11/K3: komentarz usunięty albo zmieniony ręcznie: panel to wyjaśnia, a decyzja znika', async () => {
  const word = await otworzAudyt();
  kliknij('Dodaj komentarz');
  await screen.findByText(DODANY);
  await gotowy('Cofnij');
  word.komentarze = [];
  await kliknijGotowy('Cofnij');
  await alarm('Komentarz zmienił się w dokumencie, więc go nie usunęliśmy. Usuń go ręcznie.');
  await gotowy('Dodaj komentarz');
  expect(api.historia[0]!.decyzje).toEqual({});
});

it('błąd Worda: komentarza nie ma, a treść można skopiować', async () => {
  const word = await otworzAudyt();
  word.bledy.dodajKomentarz = new BladWorda('NotImplemented', 'x');
  kliknij('Dodaj komentarz');
  await alarm('Nie udało się dodać komentarza. Dokument się nie zmienił. Skopiuj treść i dodaj komentarz ręcznie.');
  expect(screen.getByRole('button', { name: 'Kopiuj treść' })).toBeTruthy();
  expect(decyzje()).toEqual([]);
});

it('W-11/K5: w chronionym dokumencie „Dodaj komentarz” jest nieaktywny z wyjaśnieniem', async () => {
  const word = await otworzAudyt();
  word.chroniony = true;
  await idz('#/wyniki');
  await idz('#/szczegol?punkt=audyt');
  const opis = await screen.findByText(/^Dokument jest chroniony/);
  const dodaj = screen.getByRole('button', { name: 'Dodaj komentarz' });
  expect(dodaj.getAttribute('aria-disabled')).toBe('true');
  expect(dodaj.getAttribute('aria-describedby')).toBe(opis.id);
});
