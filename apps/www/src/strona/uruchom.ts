/** Klikanie w przykładach na stronie głównej. Pierwszy widok jest już w HTML, skrypt zmienia go po wyborze gościa. */
import {
  licznikDanych, licznikDecyzji, OPISY_POKAZU, OPISY_WERSJI, POCZATEK_ANONIMIZACJI, przelaczDana, widokDanej,
 widokWyniku, wynik, WYNIKI,
  type Decyzja, type KluczDanej, type StanAnonimizacji, type Wersja, type Wynik,
} from './przyklady.ts';

const jeden = (w: ParentNode, selektor: string) => w.querySelector<HTMLElement>(selektor)!;
const wszystkie = (w: ParentNode, selektor: string) => [...w.querySelectorAll<HTMLElement>(selektor)];

/** Zmienia tekst tylko wtedy, gdy jest inny, żeby czytnik ekranu nie powtarzał komunikatu. */
function wpisz(e: HTMLElement, tekst: string) {
  if (e.textContent !== tekst) e.textContent = tekst;
}

function pokazDane(korzen: HTMLElement, stan: StanAnonimizacji) {
  for (const e of wszystkie(korzen, '[data-dana]')) {
    const { tekst, postac } = widokDanej(e.dataset.dana as KluczDanej, stan);
    wpisz(e, tekst);
    e.dataset.postac = postac;
  }
}

function wcisniety(przyciski: HTMLElement[], wybrany: HTMLElement) {
  for (const p of przyciski) p.setAttribute('aria-pressed', String(p === wybrany));
}

function uruchomPokaz(korzen: HTMLElement) {
  const karty = wszystkie(korzen, '[data-karta]');
  const ukryj = jeden(korzen, '[data-ukryj]');
  const zapisy = wszystkie(korzen, '[data-zapis]');
  let karta = 'anonimizacja';
  let ukryte = false;
  const wstawione = new Set<string>();

  const pokaz = () => {
    const opis = ukryte ? OPISY_POKAZU.ukryte : OPISY_POKAZU.widoczne;
    pokazDane(korzen, { wersja: ukryte ? 'ai' : 'oryginal', zostaja: new Set() });
    wpisz(jeden(korzen, '[data-opis]'), opis.tekst);
    wpisz(ukryj, opis.przycisk);
    for (const z of zapisy) {
      const id = z.dataset.zapis as Wynik['id'];
      const { zapis, wstawiony } = widokWyniku(wynik(id), wstawione.has(id) ? 'przyjmij' : undefined);
      jeden(z, '[data-tresc]').dataset.tresc = zapis;
      jeden(z, 'ins').hidden = !wstawiony;
      const przycisk = jeden(korzen, `[data-wstaw="${id}"]`);
      const czynnosc = wstawiony ? 'Cofnij' : 'Wstaw zapis';
      wpisz(przycisk, czynnosc);
      przycisk.setAttribute('aria-label', `${czynnosc}: ${wynik(id).tytul}`);
      przycisk.classList.toggle('przycisk--drugi', wstawiony);
    }
    for (const p of wszystkie(korzen, '[data-panel]')) p.hidden = p.dataset.panel !== karta;
    wpisz(
      jeden(korzen, '[data-stan]'),
      karta === 'anonimizacja' ? opis.stan : licznikDecyzji(zapisy.length - wstawione.size),
    );
  };

  for (const k of karty) {
    k.addEventListener('click', () => {
      karta = k.dataset.karta!;
      wcisniety(karty, k);
      pokaz();
    });
  }
  ukryj.addEventListener('click', () => {
    ukryte = !ukryte;
    pokaz();
  });
  for (const p of wszystkie(korzen, '[data-wstaw]')) {
    p.addEventListener('click', () => {
      const id = p.dataset.wstaw!;
      if (!wstawione.delete(id)) wstawione.add(id);
      pokaz();
    });
  }
}

function uruchomAnonimizacje(korzen: HTMLElement) {
  const wersje = wszystkie(korzen, '[data-wersja]');
  let stan = POCZATEK_ANONIMIZACJI;

  const ustaw = (nowy: StanAnonimizacji) => {
    stan = nowy;
    pokazDane(korzen, stan);
    wcisniety(wersje, wersje.find((w) => w.dataset.wersja === stan.wersja)!);
    wpisz(jeden(korzen, '[data-tytul]'), OPISY_WERSJI[stan.wersja].tytul);
    wpisz(jeden(korzen, '[data-opis]'), OPISY_WERSJI[stan.wersja].tekst);
    wpisz(jeden(korzen, '[data-stan]'), licznikDanych(stan));
  };

  for (const w of wersje) w.addEventListener('click', () => ustaw({ ...stan, wersja: w.dataset.wersja as Wersja }));
  for (const pole of wszystkie(korzen, '[data-ukrywaj]')) {
    pole.addEventListener('change', () => ustaw(przelaczDana(stan, pole.dataset.ukrywaj as KluczDanej)));
  }
}

function uruchomSprawdzanie(korzen: HTMLElement) {
  const decyzje = new Map<Wynik['id'], Decyzja>();
  let otwarty: Wynik['id'] | undefined = WYNIKI[0]!.id;
  const naglowek = (id: string) => jeden(korzen, `#wynik-${id} [aria-expanded]`);

  const pokaz = () => {
    for (const w of WYNIKI) {
      const decyzja = decyzje.get(w.id);
      const widok = widokWyniku(w, decyzja);
      const wPanelu = jeden(korzen, `#wynik-${w.id}`);
      naglowek(w.id).setAttribute('aria-expanded', String(otwarty === w.id));
      jeden(wPanelu, '[data-szczegoly]').hidden = otwarty !== w.id;
      jeden(wPanelu, '[data-do-decyzji]').hidden = Boolean(decyzja);
      jeden(wPanelu, '[data-po-decyzji]').hidden = !decyzja;
      const stan = jeden(wPanelu, '[data-stan-wyniku]');
      wpisz(stan, widok.stan);
      stan.dataset.stanWyniku = widok.kolor;

      const wDokumencie = jeden(korzen, `[data-miejsce="${w.id}"]`);
      const zapis = jeden(wDokumencie, '[data-tresc]');
      zapis.dataset.tresc = widok.zapis;
      zapis.classList.toggle('st-wybrany', otwarty === w.id && !decyzja);
      // Miejsce bez zapisu znika, gdy zastąpi je wstawiony zapis albo komentarz.
      if (!w.zapis) zapis.hidden = Boolean(decyzja);
      jeden(wDokumencie, 'ins').hidden = !widok.wstawiony;
      jeden(wDokumencie, '[data-komentarz]').hidden = !widok.komentarz;
    }
    wpisz(jeden(korzen, '[data-stan]'), licznikDecyzji(WYNIKI.length - decyzje.size));
  };

  for (const { id } of WYNIKI) {
    const wPanelu = jeden(korzen, `#wynik-${id}`);
    naglowek(id).addEventListener('click', () => {
      otwarty = otwarty === id ? undefined : id;
      pokaz();
    });
    jeden(korzen, `[data-miejsce="${id}"] a`).addEventListener('click', (e) => {
      e.preventDefault();
      otwarty = id;
      pokaz();
      // Na telefonie panel jest pod dokumentem, więc fokus przewija do wybranego wyniku.
      naglowek(id).focus();
    });
    // Kliknięty przycisk znika, dlatego fokus przechodzi na ten, który pojawia się w jego miejscu.
    for (const p of wszystkie(wPanelu, '[data-decyzja]')) {
      p.addEventListener('click', () => {
        decyzje.set(id, p.dataset.decyzja as Decyzja);
        pokaz();
        jeden(wPanelu, '[data-cofnij]').focus();
      });
    }
    jeden(wPanelu, '[data-cofnij]').addEventListener('click', () => {
      decyzje.delete(id);
      pokaz();
      jeden(wPanelu, '[data-decyzja]').focus();
    });
  }
}

export function uruchomPrzyklady(dokument: ParentNode) {
  uruchomPokaz(jeden(dokument, '[data-przyklad="pokaz"]'));
  uruchomAnonimizacje(jeden(dokument, '[data-przyklad="anonimizacja"]'));
  uruchomSprawdzanie(jeden(dokument, '[data-przyklad="sprawdzanie"]'));
}
