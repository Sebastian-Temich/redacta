import { describe, expect, it } from 'vitest';
import { czytajPakiet, czytajZaznaczenie } from '../odczyt/dokument.ts';
import { komentarze, naglowek, plikDocx, przypisy, stopka, tabela, wstawione, zdanie } from '../odczyt/plikTestowy.ts';
import { AtrapaWorda } from '../word/atrapa.ts';
import { celPrzejscia, niedokonczoneMiejsca } from './niedokonczone.ts';
import { cytat } from './wynik.ts';

const czytaj = (tresc: string, inne = {}) => czytajPakiet(plikDocx(tresc, inne));

describe('niedokończone miejsca w dokumencie (W-27)', () => {
  it('są w treści, tabeli, nagłówku, stopce, przypisie i śledzonej wstawce, a nie w komentarzu i właściwościach', () => {
    const odczyt = czytaj(zdanie('Umowa z dnia [data]') + tabela('Cena: ____') + wstawione('przez [liczba] godzin'), {
      'word/header1.xml': naglowek('Nr [numer]'),
      'word/footer1.xml': stopka('Strona: do uzupełnienia'),
      'word/footnotes.xml': przypisy('Zobacz [nazwa]'),
      'word/comments.xml': komentarze('Redacta: wpisz [data]'),
      'docProps/core.xml': '<cp:coreProperties><dc:title>[tytuł umowy]</dc:title></cp:coreProperties>',
    });
    expect(niedokonczoneMiejsca(odczyt).map((m) => [m.fragment.czesc, cytat(m).zapis, celPrzejscia(odczyt, m)?.tekst])).toEqual([
      ['tresc', '[data]', '[data]'],
      ['tabela', '____', '____'],
      ['tresc', '[liczba]', '[liczba]'],
      ['naglowek', '[numer]', undefined],
      ['stopka', 'do uzupełnienia', undefined],
      ['przypis', '[nazwa]', undefined],
    ]);
  });

  it('działa też w zaznaczonym fragmencie, bez przejścia', () => {
    const odczyt = czytajZaznaczenie('Umowa z dnia [data]');
    const [miejsce] = niedokonczoneMiejsca(odczyt);
    expect(cytat(miejsce!).zapis).toBe('[data]');
    expect(celPrzejscia(odczyt, miejsce!)).toBeUndefined();
  });
});

describe('przejście do właściwego z takich samych miejsc', () => {
  /** Akapity, po których panel przechodzi kolejno do każdego miejsca. */
  async function przejscia(akapity: string[]) {
    const pakiet = plikDocx(akapity.map(zdanie).join(''));
    const odczyt = czytajPakiet(pakiet);
    const word = new AtrapaWorda(pakiet);
    const cele = niedokonczoneMiejsca(odczyt).map((m) => ({ m, cel: celPrzejscia(odczyt, m)! }));
    for (const { m, cel } of cele) {
      await word.przejdzDoMiejsca(cel);
      expect(word.kursor).toEqual({ akapit: m.fragment.akapit, znak: m.start });
      expect(word.zaznaczenie).toBe(cytat(m).zapis);
    }
    return { word, cele };
  }

  it('rozróżnia je po otoczeniu, a gdy jest takie samo, po numerze', async () => {
    const { cele } = await przejscia(['Od [data] do [data].', 'Podpisano [data]', 'Termin: [data]', 'Termin: [data]', '[data] [data]']);
    expect(cele).toHaveLength(7);
  });

  it('krótka linia, która jest początkiem dłuższej, też jest trafiana', async () => {
    await przejscia(['Kwota ________ zł', 'Kwota ____ zł', 'Inna ____']);
  });

  it('po uzupełnieniu jednego z takich samych miejsc zgłasza zmianę, zamiast przejść do drugiego', async () => {
    const { word, cele } = await przejscia(['Termin: [data]', 'Termin: [data]']);
    word.akapity[0] = 'Termin: 1 maja';
    for (const { cel } of cele) await expect(word.przejdzDoMiejsca(cel)).rejects.toMatchObject({ kod: 'nie_znaleziono_tekstu' });
  });
});
