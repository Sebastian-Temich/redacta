/**
 * Zbudowane poradniki i dane dla wyszukiwarek (W-16/K4, W-25/K4). HTML czytamy bez uruchamiania skryptów, tak jak
 * wyszukiwarka. Wzorcem tekstów są plansze w docs/00-intake/zrodla/wyglad-v10/zrodla/. Klikanie: e2e/poradniki.spec.ts.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Window } from 'happy-dom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { zbudujSerwis } from '../strona/zbuduj.ts';

const PLANSZE = {
  'sprawdzenie-dokumentu-rodo-ai-act': 'Dokument',
  'anonimizacja-dokumentow-bip': 'Anonimizacja',
  'umowa-powierzenia-rodo': 'Umowa',
  'klauzula-informacyjna-rodo': 'Klauzula',
  'polityka-korzystania-z-ai': 'Polityka',
};
const PORADNIKI = Object.entries(PLANSZE);
const STRONY = ['index', ...Object.keys(PLANSZE)];
const ADRES = 'https://redacta.example';

let serwis: Awaited<ReturnType<typeof zbudujSerwis>>;
beforeAll(async () => {
  serwis = await zbudujSerwis({ REDACTA_ADRES_PUBLICZNY: ADRES });
}, 180_000);
afterAll(() => serwis?.usun());

function dokument(html: string): Document {
  const okno = new Window({ settings: { disableJavaScriptEvaluation: true, disableCSSFileLoading: true } });
  okno.document.write(html);
  return okno.document as unknown as Document;
}
const strona = (nazwa: string) => dokument(serwis.czytaj(`${nazwa}.html`));
const plansza = (nazwa: string) =>
  dokument(
    readFileSync(
      path.resolve(import.meta.dirname, `../../../../docs/00-intake/zrodla/wyglad-v10/zrodla/${nazwa}.dc.html`),
      'utf8',
    ),
  );
const tekst = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
const teksty = (d: ParentNode, selektor: string) => [...d.querySelectorAll(selektor)].map(tekst);
const opis = (d: Document) => d.querySelector('meta[name=description]')?.getAttribute('content');

interface Wezel {
  '@type': string;
  name?: string;
  headline?: string;
  description?: string;
  inLanguage?: string;
  publisher?: { name: string };
  mainEntity?: { name: string; acceptedAnswer: { text: string } }[];
}
function dane(d: Document): Wezel[] {
  const skrypty = d.querySelectorAll('script[type="application/ld+json"]');
  expect(skrypty).toHaveLength(1);
  const { '@context': kontekst, '@graph': graf } = JSON.parse(skrypty[0]!.textContent!) as {
    '@context': string;
    '@graph': Wezel[];
  };
  expect(kontekst).toBe('https://schema.org');
  return graf;
}

describe('W-16/K4: sześć stron dla wyszukiwarek', () => {
  it('tytuł i opis każdej strony są takie jak na planszy SEO', () => {
    const wiersze = [...plansza('SEO').querySelectorAll('tbody tr')].map((w) => teksty(w, 'td').slice(0, 3));
    expect(wiersze).toHaveLength(6);
    const zbudowane = STRONY.map((s) => {
      const d = strona(s);
      return [s === 'index' ? '/' : `/${s}`, d.title, opis(d)];
    });
    expect(zbudowane).toEqual(wiersze);
  });

  it.each(STRONY)('%s: jeden h1, a pytania w danych strukturalnych są takie jak na stronie', (nazwa) => {
    const d = strona(nazwa);
    expect(d.querySelectorAll('h1')).toHaveLength(1);
    const naStronie = [...d.querySelectorAll('#pytania details')].map((e) => [
      tekst(e.querySelector('summary')),
      tekst(e.querySelector('p')),
    ]);
    expect(naStronie.length).toBeGreaterThan(0);
    const pytania = dane(d).find((w) => w['@type'] === 'FAQPage')?.mainEntity;
    expect(pytania?.map((p) => [p.name, p.acceptedAnswer.text])).toEqual(naStronie);
  });

  it.each(PORADNIKI)('%s: artykuł w danych strukturalnych ma nagłówek, opis i wydawcę ze strony', (nazwa) => {
    const d = strona(nazwa);
    const artykul = dane(d).find((w) => w['@type'] === 'Article')!;
    expect(artykul.headline).toBe(tekst(d.querySelector('h1')));
    expect(artykul.description).toBe(opis(d));
    expect(artykul.inLanguage).toBe(d.documentElement.lang);
    expect(tekst(d.querySelector('footer address'))).toContain(artykul.publisher!.name);
  });

  it.each(PORADNIKI)('%s: z adresem publicznym ma adres kanoniczny i jest w mapie strony', (nazwa) => {
    const d = strona(nazwa);
    expect(d.querySelector('link[rel=canonical]')?.getAttribute('href')).toBe(`${ADRES}/${nazwa}`);
    expect(d.querySelector('meta[name=robots]')).toBeNull();
    expect(serwis.czytaj('sitemap.xml')).toContain(`<loc>${ADRES}/${nazwa}</loc>`);
  });
});

describe('W-25/K4: treść poradnika jest w kodzie strony', () => {
  it.each(PORADNIKI)('%s: teksty, tabele i źródła są słowo w słowo z planszy', (nazwa, nazwaPlanszy) => {
    const wzor = plansza(nazwaPlanszy).querySelector('main')!;
    const tresc = strona(nazwa).querySelector('main')!;
    // Zdanie obok formularza jest inne na każdej planszy. Resztę formularza sprawdza strona.test.ts.
    const zdanie = (e: ParentNode, sekcja: string) => tekst(e.querySelector(`${sekcja} h2 ~ p, ${sekcja} h2 ~ * p`));
    expect(zdanie(tresc, '#zapis')).toBe(zdanie(wzor, '#lista'));
    for (const e of wzor.querySelectorAll('#lista, a[href="#lista"]')) e.remove();
    for (const e of tresc.querySelectorAll('#zapis, a[href="#zapis"]')) e.remove();

    const bloki = 'nav, h1, h2, h3, p, thead th, tbody th, tbody td, summary';
    // „Źródła” są na stronie nagłówkiem h2, bo nie należą do pytań; kolejność i treść się nie zmienia.
    // Pusty narożnik tabeli porównawczej nie jest na stronie nagłówkiem, więc puste komórki pomijamy.
    // Twarde spacje zostają, żeby porównać także je.
    const doslownie = (e: ParentNode) =>
      [...e.querySelectorAll(bloki)].map((b) => b.textContent.replace(/[ \n\t]+/g, ' ').trim()).filter(Boolean);
    expect(doslownie(tresc)).toEqual(doslownie(wzor));
    expect(teksty(tresc, 'section:first-of-type')[0]).toContain('Stan prawny: grudzień 2026 r.');

    const zrodla = (e: ParentNode) =>
      [...e.querySelectorAll('a[href^="https:"]')].map((a) => [tekst(a), a.getAttribute('href')]);
    expect(zrodla(tresc)).toEqual(zrodla(wzor));
    expect(teksty(tresc, '*').join(' ')).not.toMatch(/\[[^\]]*\]/);
  });
});
