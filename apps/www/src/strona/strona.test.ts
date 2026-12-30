/** Zbudowana strona główna, 404 i rama serwisu (W-16, W-25). Klikanie w przeglądarce: e2e/strona-glowna.spec.ts. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Window } from 'happy-dom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { menu, SEKCJE, stopka } from '../nawigacja.ts';
import { istniejacePoradniki, poradnikiZPlikow } from './poradniki.ts';
import { PYTANIA } from './pytania.ts';
import { uruchomPrzyklady } from './uruchom.ts';
import { daneIskt } from './ustawienia.ts';
import { zbudujSerwis } from './zbuduj.ts';

type Serwis = Awaited<ReturnType<typeof zbudujSerwis>>;

const ADRES = 'https://redacta.example';
const ISKT = {
  REDACTA_ISKT_SIEDZIBA: 'ul. Wzorcowa 1, 00-000 Przykładowo',
  REDACTA_ISKT_NIP: '123-456-32-18',
  REDACTA_ISKT_EMAIL: 'kontakt@iskt.example',
  REDACTA_ISKT_TELEFON: '32 000 00 00',
};
const PIEC = [
  '/anonimizacja-dokumentow-bip', '/sprawdzenie-dokumentu-rodo-ai-act', '/umowa-powierzenia-rodo',
  '/klauzula-informacyjna-rodo', '/polityka-korzystania-z-ai',
];

let bez: Serwis;
let zDanymi: Serwis;
beforeAll(async () => {
  bez = await zbudujSerwis();
  zDanymi = await zbudujSerwis({ REDACTA_ADRES_PUBLICZNY: ADRES, ...ISKT });
}, 180_000);
afterAll(() => {
  bez?.usun();
  zDanymi?.usun();
});

function otworz(serwis: Serwis, plik: string): Document {
  const okno = new Window({ settings: { disableJavaScriptEvaluation: true, disableCSSFileLoading: true } });
  okno.document.write(serwis.czytaj(plik));
  return okno.document as unknown as Document;
}
const tekst = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
const adresy = (d: ParentNode) => [...d.querySelectorAll('a')].map((a) => a.getAttribute('href')!);

describe('W-16/K3: dane ISKT', () => {
  it('bez konfiguracji nie ma nawiasów [...] ani danych', () => {
    for (const plik of ['index.html', '404.html']) {
      const d = otworz(bez, plik);
      for (const s of d.querySelectorAll('script')) s.remove();
      expect(tekst(d.body), plik).not.toMatch(/\[[^\]]*\]/);
      expect(tekst(d.querySelector('footer')), plik).not.toMatch(/NIP|@|\d{3}/);
    }
    expect(tekst(otworz(bez, 'index.html').querySelector('address'))).toBe('ISKT');
  });

  it('ustawione wartości są w stopce', () => {
    const adres = otworz(zDanymi, 'index.html').querySelector('footer address')!;
    for (const w of Object.values(ISKT)) expect(tekst(adres)).toContain(w);
    expect(adresy(adres)).toEqual(['mailto:kontakt@iskt.example', 'tel:320000000']);
  });

  it('same odstępy to brak wartości, a nazwy zmiennych są w .env.example bez wartości', () => {
    expect(daneIskt({ REDACTA_ISKT_NIP: '  ' }).nip).toBeUndefined();
    const wzor = readFileSync(path.resolve(import.meta.dirname, '../../../../.env.example'), 'utf8');
    for (const n of [...Object.keys(ISKT), 'REDACTA_ADRES_PUBLICZNY']) expect(wzor.split('\n')).toContain(`${n}=`);
  });
});

describe('W-25/K5: wyszukiwarki', () => {
  const strony = ['index', '404', 'logowanie', 'rejestracja', 'konto', 'regulamin', 'informacja-o-danych', 'haslo/nowe'];
  const noindex = (s: Serwis, p: string) => otworz(s, `${p}.html`).querySelector('meta[name=robots]')?.getAttribute('content');
  const kanoniczny = (s: Serwis, p: string) => otworz(s, `${p}.html`).querySelector('link[rel=canonical]')?.getAttribute('href');

  it('bez adresu publicznego każda strona ma noindex i nie ma mapy', () => {
    for (const p of strony) {
      expect(noindex(bez, p), p).toBe('noindex');
      expect(kanoniczny(bez, p), p).toBeUndefined();
    }
    expect(bez.jest('sitemap.xml')).toBe(false);
  });

  it('z adresem strona główna ma adres kanoniczny i jest w mapie, a konto i 404 nadal mają noindex', () => {
    expect(noindex(zDanymi, 'index')).toBeUndefined();
    expect(kanoniczny(zDanymi, 'index')).toBe(`${ADRES}/`);
    for (const p of strony.slice(1)) expect(noindex(zDanymi, p), p).toBe('noindex');
    const mapa = [...zDanymi.czytaj('sitemap.xml').matchAll(/<loc>(.+?)<\/loc>/g)].map((m) => m[1]);
    expect(mapa).toContain(`${ADRES}/`);
    expect(mapa.filter((a) => !a!.match(/\/$/) && !PIEC.includes(new URL(a!).pathname))).toEqual([]);
  });
});

describe('Uklad.astro', () => {
  it('wpisuje tytuł, opis i dane strukturalne strony', () => {
    const d = otworz(bez, 'index.html');
    expect(d.title).toBe('Redacta: anonimizacja i przegląd dokumentów w Wordzie');
    expect(d.querySelector('meta[name=description]')?.getAttribute('content')).toMatch(/^Wtyczka do Worda z dwiema funkcjami/);
    expect(d.querySelectorAll('h1')).toHaveLength(1);
    const dane = JSON.parse(d.querySelector('script[type="application/ld+json"]')!.textContent!) as {
      '@graph': { '@type': string; mainEntity?: { name: string; acceptedAnswer: { text: string } }[] }[];
    };
    const pytania = dane['@graph'].find((x) => x['@type'] === 'FAQPage')!.mainEntity!;
    const naStronie = [...d.querySelectorAll('#pytania details')].map((e) => [
      tekst(e.querySelector('summary')), tekst(e.querySelector('p')),
    ]);
    expect(pytania.map((p) => [p.name, p.acceptedAnswer.text])).toEqual(naStronie);
    expect(naStronie).toHaveLength(PYTANIA.length);
  });

  it('pierwszy odnośnik na stronie głównej, 404 i stronach konta prowadzi do treści', () => {
    for (const plik of ['index.html', '404.html', 'logowanie.html']) {
      const d = otworz(bez, plik);
      const pierwszy = d.querySelector('a, button, input')!;
      expect([tekst(pierwszy), pierwszy.getAttribute('href')], plik).toEqual(['Przejdź do treści', '#tresc']);
      expect(d.querySelector('#tresc')?.tagName, plik).toBe('MAIN');
    }
  });

  it('strona bez opisu i danych nie ma pustych znaczników', () => {
    const d = otworz(bez, 'regulamin.html');
    expect(d.querySelector('meta[name=description], script[type="application/ld+json"]')).toBeNull();
  });
});

describe('poradniki w menu, stopce i treści', () => {
  const plik = (adres: string) => `../poradniki${adres}.ts`;

  it('są tylko te, które mają plik w src/poradniki/', () => {
    expect(poradnikiZPlikow([])).toEqual([]);
    const dwa = poradnikiZPlikow([plik(PIEC[2]!), plik(PIEC[0]!), '../poradniki/typy.ts', `../poradniki${PIEC[1]}.test.ts`]);
    expect(dwa.map((p) => p.adres)).toEqual([PIEC[0], PIEC[2]]);

    expect(stopka([]).map((k) => k.tytul)).toEqual(['Produkt', 'Ochrona danych', 'Dokumenty']);
    const wStopce = stopka(dwa).flatMap((k) => k.odnosniki.map((o) => o.adres));
    expect(wStopce.filter((a) => PIEC.includes(a))).toEqual([PIEC[0], PIEC[2], PIEC[2]]);
  });

  it('menu ma sekcje strony głównej, a na stronie poradnika istniejące poradniki', () => {
    const wszystkie = poradnikiZPlikow(PIEC.map(plik));
    expect(menu('/', wszystkie)).toEqual(SEKCJE);
    expect(menu(PIEC[3]!, wszystkie).map((o) => o.adres)).toEqual(PIEC);
    expect(menu(PIEC[3]!, [])).toEqual(SEKCJE);
  });

  it('na zbudowanej stronie głównej i 404 każdy odnośnik prowadzi do strony i sekcji, która istnieje', () => {
    const glowna = otworz(bez, 'index.html');
    const istniejace = istniejacePoradniki.map((p) => p.adres);
    expect(PIEC.filter((p) => adresy(glowna.querySelector('main')!).includes(p)).sort()).toEqual([...istniejace].sort());
    expect(PIEC.filter((p) => adresy(glowna.querySelector('footer')!).includes(p)).sort()).toEqual([...istniejace].sort());
    for (const p of ['index.html', '404.html']) {
      for (const a of adresy(otworz(bez, p))) {
        const { pathname, hash } = new URL(a, `https://x.example/${p === '404.html' ? '404' : ''}`);
        expect(bez.jest(pathname === '/' ? 'index.html' : `${pathname.slice(1)}.html`), a).toBe(true);
        if (hash) expect(glowna.querySelector(hash), a).not.toBeNull();
      }
    }
  });

});

describe('W-24: zapis na listę oczekujących', () => {
  const STRONY = ['index', ...PIEC.map((p) => p.slice(1))];

  it.each(STRONY)('/%s: menu, nagłówek i stopka prowadzą do jedynego formularza, który zna swoją stronę', (nazwa) => {
    const d = otworz(bez, `${nazwa}.html`);
    const formularze = d.querySelectorAll<HTMLElement>('form');
    expect(formularze).toHaveLength(1);
    expect(formularze[0]!.closest('section')!.id).toBe('zapis');
    expect(formularze[0]!.dataset.strona).toBe(nazwa === 'index' ? '/' : `/${nazwa}`);
    const doFormularza = [...d.querySelectorAll('a[href="#zapis"]')].map(tekst);
    expect(doFormularza).toEqual(['Zapisz się', 'Zapisz się na listę oczekujących', 'Lista oczekujących']);
    const id = [...d.querySelectorAll('[id]')].map((e) => e.id);
    expect(id.filter((x, i) => id.indexOf(x) !== i), 'powtórzone id').toEqual([]);
    for (const pole of d.querySelectorAll('#zapis :is(input, select)')) {
      expect(d.querySelector(`label[for="${pole.id}"]`), pole.id).not.toBeNull();
    }
    expect(d.querySelector('#zapis a[href="/informacja-o-danych"]')).not.toBeNull();
  });

  it('dane kontaktowe ISKT są przy formularzu tylko po ustawieniu', () => {
    for (const nazwa of STRONY) {
      const adresyPrzy = (s: Serwis) => adresy(otworz(s, `${nazwa}.html`).querySelector('.za-opis')!);
      expect(adresyPrzy(zDanymi), nazwa).toEqual(['mailto:kontakt@iskt.example', 'tel:320000000']);
      expect(adresyPrzy(bez), nazwa).toEqual([]);
      expect(tekst(otworz(bez, `${nazwa}.html`).querySelector('.za-opis')), nazwa).not.toContain('Masz pytanie?');
    }
  });
});

describe('#74: treść po zbudowaniu strony', () => {
  it('przykładowa umowa ma spacje przed NIP-em, nazwiskiem i telefonem', () => {
    const umowa = tekst(otworz(bez, 'index.html').querySelector('[data-przyklad="sprawdzanie"] .st-kartka'));
    for (const zapis of ['NIP 123-456-32-18', 'przez: Jan Testowy', 'przez: Anna Wzorcowa', 'tel. 32 000 00 00']) {
      expect(umowa).toContain(zapis);
    }
  });

  it('krok 2 na /rejestracja mówi o organizacji i trybie demo', () => {
    const kroki = [...otworz(bez, 'rejestracja.html').querySelectorAll('.kroki li')].map(tekst);
    expect(kroki[1]).toBe('Dostajesz dostęp od organizacji albo włączasz tryb demo.');
  });
});

describe('W-16/K2: przykłady', () => {
  const otworzPrzyklad = (nazwa: string) => {
    const d = otworz(bez, 'index.html');
    uruchomPrzyklady(d);
    const korzen = d.querySelector<HTMLElement>(`[data-przyklad="${nazwa}"]`)!;
    const przycisk = (napis: string) =>
      [...korzen.querySelectorAll<HTMLElement>('button')].find(
        (b) => !b.closest('[hidden]') && (b.getAttribute('aria-label') ?? tekst(b)) === napis,
      )!;
    return {
      d, korzen, przycisk,
      stan: () => tekst(korzen.querySelector('[data-stan]')),
      dana: (k: string) => tekst(korzen.querySelector(`[data-dana="${k}"]`)),
      miejsce: (id: string) => korzen.querySelector<HTMLElement>(`[data-miejsce="${id}"]`)!,
      wynik: (id: string) => korzen.querySelector<HTMLElement>(`#wynik-${id}`)!,
    };
  };

  it('HTML bez skryptów jest taki sam jak pierwszy widok po uruchomieniu skryptu', () => {
    const d = otworz(bez, 'index.html');
    const przed = d.body.innerHTML;
    uruchomPrzyklady(d);
    // Przełączenie tam i z powrotem przelicza cały widok.
    const kliknij = (s: string) => d.querySelector<HTMLElement>(s)!.click();
    kliknij('[data-karta="sprawdzanie"]');
    kliknij('[data-karta="anonimizacja"]');
    kliknij('[data-wersja="oryginal"]');
    kliknij('[data-wersja="ai"]');
    kliknij('#wynik-eog button');
    kliknij('#wynik-usun button');
    const bezPustych = (html: string) => html.replaceAll(' class=""', '');
    expect(bezPustych(d.body.innerHTML)).toBe(bezPustych(przed));
  });

  it('anonimizacja: wersje dokumentu i odznaczanie danych', () => {
    const p = otworzPrzyklad('anonimizacja');
    expect([p.dana('osoba'), p.stan()]).toEqual(['OSOBA_1', 'Do ukrycia: 7 z 7']);
    p.przycisk('Kopia do publikacji').click();
    expect(p.dana('osoba')).toBe('dane osoby');
    expect(p.przycisk('Kopia do publikacji').getAttribute('aria-pressed')).toBe('true');
    p.przycisk('Oryginał').click();
    expect(p.dana('osoba')).toBe('Jan Testowy');
    expect(tekst(p.korzen.querySelector('[data-tytul]'))).toBe('Dane znalezione w dokumencie');

    p.korzen.querySelector<HTMLElement>('[data-ukrywaj="osoba"]')!.click();
    expect([p.dana('osoba'), p.dana('firma'), p.stan()]).toEqual(['Jan Testowy', 'FIRMA_1', 'Do ukrycia: 6 z 7']);
    expect(p.przycisk('Kopia do AI').getAttribute('aria-pressed')).toBe('true');
    p.korzen.querySelector<HTMLElement>('[data-ukrywaj="osoba"]')!.click();
    expect(p.dana('osoba')).toBe('OSOBA_1');
  });

  it('sprawdzanie: wstawienie brakującego zapisu i cofnięcie, z fokusem na nowym przycisku', () => {
    const p = otworzPrzyklad('sprawdzanie');
    const ins = p.miejsce('usun').querySelector('ins')!;
    const luka = p.miejsce('usun').querySelector('a')!;
    p.przycisk('Wstaw zapis').click();
    expect([ins.hidden, luka.hidden, p.stan()]).toEqual([false, true, 'Do decyzji: 3']);
    expect(tekst(p.wynik('usun').querySelector('[data-stan-wyniku]'))).toBe('Wstawiono');
    expect(p.d.activeElement).toBe(p.przycisk('Cofnij'));
    p.przycisk('Cofnij').click();
    expect([ins.hidden, luka.hidden, p.stan()]).toEqual([true, false, 'Do decyzji: 4']);
    expect(p.d.activeElement).toBe(p.przycisk('Wstaw zapis'));
  });

  it('sprawdzanie: zapis w umowie otwiera wynik, a decyzje zmieniają dokument', () => {
    const p = otworzPrzyklad('sprawdzanie');
    const zapis = p.miejsce('podwykonawcy').querySelector<HTMLElement>('a')!;
    zapis.click();
    expect(p.wynik('podwykonawcy').querySelector('button')!.getAttribute('aria-expanded')).toBe('true');
    expect(p.wynik('usun').querySelector<HTMLElement>('[data-szczegoly]')!.hidden).toBe(true);
    p.przycisk('Wstaw zapis').click();
    expect(zapis.dataset.tresc).toBe('skreslony');

    p.miejsce('eog').querySelector<HTMLElement>('a')!.click();
    p.przycisk('Treść wystarcza').click();
    expect(p.miejsce('eog').querySelector('ins')!.hidden).toBe(true);
    expect(tekst(p.wynik('eog').querySelector('[data-stan-wyniku]'))).toBe('Wystarcza');

    p.miejsce('naruszenia').querySelector<HTMLElement>('a')!.click();
    p.przycisk('Dodaj komentarz').click();
    expect(p.miejsce('naruszenia').querySelector<HTMLElement>('[data-komentarz]')!.hidden).toBe(false);
    p.miejsce('usun').querySelector<HTMLElement>('a')!.click();
    p.przycisk('Dodaj komentarz').click();
    expect(p.stan()).toBe('Wszystko sprawdzone');
  });

  it('pokaz obok nagłówka: ukrycie danych i wstawienie zapisu', () => {
    const p = otworzPrzyklad('pokaz');
    expect([p.dana('nip'), p.stan()]).toEqual(['123-456-32-18', 'Znalezione dane: 5']);
    expect(p.korzen.querySelectorAll('[data-dana]')).toHaveLength(5);
    p.przycisk('Ukryj dane').click();
    expect([p.dana('nip'), p.stan()]).toEqual(['NIP_1', 'Dane ukryte']);
    p.przycisk('Przywróć dane').click();
    expect(p.dana('nip')).toBe('123-456-32-18');

    p.przycisk('Sprawdzanie dokumentów').click();
    expect(p.stan()).toBe('Do decyzji: 2');
    p.przycisk('Wstaw zapis: Dalsze powierzenie').click();
    expect(p.stan()).toBe('Do decyzji: 1');
    p.przycisk('Cofnij: Dalsze powierzenie').click();
    expect(p.stan()).toBe('Do decyzji: 2');
  });
});
