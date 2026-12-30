/** W-18/K8: panel i raport nie stwierdzają zgodności ani niezgodności z prawem. */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { regulyListyWersji2, type TrescListy } from '@redacta/kontrakt';
import { describe, expect, it } from 'vitest';
import listaOgolna from '../../../packages/silnik/dane/lista-ogolna-przykladowa.json';
import listaPrzykladowa from '../../../packages/silnik/dane/lista-przykladowa.json';
import kompletna from '../../../packages/silnik/dane/umowa-przykladowa-1-kompletna.json';
import dwaBraki from '../../../packages/silnik/dane/umowa-przykladowa-2-dwa-braki.json';
import sameBraki from '../../../packages/silnik/dane/umowa-przykladowa-3-same-braki.json';
import { czytajPakiet } from './odczyt/dokument.ts';
import { plikDocx, zdanie } from './odczyt/plikTestowy.ts';
import type { Sprawdzenie } from './odczyt/sprawdzenie.ts';
import { utworzDocx } from './raport/docx.ts';
import { utworzRaport } from './raport/raport.ts';
import type { Biezace } from './sprawdzenie/kontekst.tsx';
import { policzCzesc } from './sprawdzenie/wynik.ts';
import { akapityPakietu } from './word/pakiet.ts';

/** Każde słowo o zgodności, nie tylko całe stwierdzenie, bo łatwiej dopisać wyjątek niż przewidzieć zdanie. */
const ZAKAZANE =
  /(?<!\p{L})(nie)?zgodn\p{L}*|(?<!\p{L})(nie)?legaln\p{L}*|spełnia\p{L}* (wymog|wymag|rodo|praw|przepis)|narusza\p{L}* (praw|przepis|rodo|ustaw)|(umowa|dokument) jest (poprawn|dobr|prawidłow|w porządku)/iu;
/** Zdanie z karty W-18. Liczy się tylko w całości. */
const ZDANIE_Z_KARTY = 'To nie znaczy, że dokument jest zgodny z przepisami.';
const bezZdania = (tekst: string) => tekst.replaceAll(ZDANIE_Z_KARTY, '');

describe('W-18/K8: teksty nie mówią o zgodności z prawem', () => {
  it('wzorzec wykrywa stwierdzenia, a zdanie z karty przepuszcza tylko w całości', () => {
    for (const t of [
      'Dokument jest zgodny z przepisami.', 'Umowa niezgodna z RODO', 'Sprawdzamy zgodność', 'Dokument spełnia wymogi RODO',
      'Umowa narusza przepisy', 'Nie potwierdza zgodności z przepisami.',
    ]) expect(bezZdania(t), t).toMatch(ZAKAZANE);
    for (const t of [ZDANIE_Z_KARTY, 'Strony uzgodniły inaczej', 'Termin zgłaszania naruszeń']) {
      expect(bezZdania(t), t).not.toMatch(ZAKAZANE);
    }
  });

  it('żaden plik panelu nie ma takiego tekstu', () => {
    const pliki = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' }).filter(
      (p) => /\.tsx?$/.test(p) && !/\.test\.|plikTestowy|^testy\.tsx$/.test(p),
    );
    expect(pliki.length).toBeGreaterThan(40);
    for (const p of pliki) {
      // Diagnostyka ekranu „Próba” porównuje treść zmiany z oczekiwaną, a nie dokument z prawem.
      const kod = readFileSync(path.join(import.meta.dirname, p), 'utf8').replace('`Treść zgodna: ', '');
      expect(bezZdania(kod), p).not.toMatch(ZAKAZANE);
    }
  });

  const KLUB = 'Prowadzimy księgę zawodników i spis drużyn.\nNumer koszulki jest na karcie.\nBrudnopis.';
  const DOKUMENTY = {
    kompletna: kompletna.tekst,
    'dwa braki': dwaBraki.tekst,
    'same braki': sameBraki.tekst,
    'umowa z uwagami przeglądu': `${dwaBraki.tekst}\n${KLUB}`,
    'bez uwag': 'Zamówienie krzeseł',
  };

  /** Lista szczegółowa i przegląd z przykładów, bez decyzji. */
  function czesci(tekst: string, id?: string): Record<'szczegolowa' | 'ogolna', Biezace> {
    const odczyt = czytajPakiet(plikDocx(tekst.split('\n').map(zdanie).join('')));
    const czesc = (rodzaj: 'szczegolowa' | 'ogolna', tresc: unknown): Biezace => {
      const reguly = regulyListyWersji2(tresc as TrescListy, rodzaj);
      const wspolne = {
        lista: { id: rodzaj, nazwa: reguly.nazwa, wersja: '1.0', stan_prawny: reguly.stan_prawny }, zakres: 'dokument' as const, odczyt,
      };
      const sprawdzenie: Sprawdzenie = reguly.rodzaj === 'ogolna'
        ? { ...wspolne, punkty: reguly.punkty, sygnaly: reguly.sygnaly, zastapione: [] }
        : { ...wspolne, punkty: reguly.punkty };
      return {
        sprawdzenie, kiedy: new Date('2026-12-27T13:05:00Z'), punkty: policzCzesc(sprawdzenie).punkty, decyzje: {}, ...(id && { id }),
      };
    };
    return { szczegolowa: czesc('szczegolowa', listaPrzykladowa), ogolna: czesc('ogolna', listaOgolna) };
  }

  it.each(Object.entries(DOKUMENTY))('raport nie ma takiego tekstu: %s', (_, tekst) => {
    for (const id of ['zapisane', undefined]) {
      const { szczegolowa, ogolna } = czesci(tekst, id);
      for (const wybrane of [[szczegolowa, ogolna], [szczegolowa], [ogolna]]) {
        const raport = utworzRaport(wybrane, { dokument: 'umowa.docx', osoba: 'Jan Testowy' });
        const akapity = [...akapityPakietu(utworzDocx(raport)), raport.stopka];
        expect(akapity.length).toBeGreaterThan(8);
        for (const a of akapity) expect(bezZdania(a)).not.toMatch(ZAKAZANE);
      }
    }
  });

  it('raport nazywa stany słowami z karty', () => {
    const { ogolna } = czesci(DOKUMENTY['umowa z uwagami przeglądu'], 'zapisane');
    const akapity = akapityPakietu(utworzDocx(utworzRaport([ogolna], { dokument: 'umowa.docx', osoba: 'Jan Testowy' })));
    expect(akapity).toEqual(expect.arrayContaining(['Status: Nie znaleźliśmy informacji', 'Status: Zwróć uwagę']));
  });
});
