import type { BladFormularza } from './walidacja.ts';

export function element<E extends HTMLElement = HTMLElement>(selektor: string): E {
  const e = document.querySelector<E>(selektor);
  if (!e) throw new Error(`Brak elementu ${selektor}`);
  return e;
}

/** Pomija wywołania, dopóki poprzednie trwa. `true` z pracy zostawia blokadę, bo strona się zmienia. */
export function jednoNaRaz(praca: () => Promise<boolean>): { uruchom: () => Promise<void>; odblokuj: () => void } {
  let trwa = false;
  return {
    async uruchom() {
      if (trwa) return;
      trwa = true;
      try {
        trwa = await praca();
      } catch (blad) {
        trwa = false;
        throw blad;
      }
    },
    odblokuj: () => void (trwa = false),
  };
}

interface Opcje {
  /** Napis na zablokowanym przycisku. */
  wTrakcie: string;
  sprawdz: (pola: FormData) => BladFormularza | undefined;
  /** Adres następnej strony, błąd albo nic, gdy formularz zostaje. */
  wyslij: (pola: FormData) => Promise<string | BladFormularza | undefined>;
}

/** Pokazuje formularz (bez skryptu jest ukryty) i obsługuje wysyłkę, blokadę pól i przycisku, błędy i fokus. */
export function uruchomFormularz({ wTrakcie, sprawdz, wyslij }: Opcje) {
  const formularz = element<HTMLFormElement>('form');
  const przycisk = element<HTMLButtonElement>('form button[type="submit"]');
  const alert = element('#blad');
  const napis = przycisk.textContent;
  /** Przed tym elementem stoi komunikat, który nie dotyczy konkretnego pola. */
  const zaKomunikatem = alert.nextElementSibling ?? przycisk;

  const wszystkie = () => formularz.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select');
  const pole = (nazwa: string) => [...wszystkie()].find((p) => p.name === nazwa);

  function wyczysc() {
    alert.textContent = '';
    for (const p of wszystkie()) {
      p.removeAttribute('aria-invalid');
      if (p.dataset.opis) p.setAttribute('aria-describedby', p.dataset.opis);
      else p.removeAttribute('aria-describedby');
    }
  }

  function pokaz({ komunikat, pola }: BladFormularza) {
    const ostatnie = pola.length ? pole(pola.at(-1)!) : null;
    if (ostatnie) (ostatnie.closest('.pole, .wybor') ?? ostatnie).after(alert);
    else zaKomunikatem.before(alert);
    alert.textContent = komunikat;
    for (const nazwa of pola) {
      const p = pole(nazwa);
      p?.setAttribute('aria-invalid', 'true');
      p?.setAttribute('aria-describedby', [p.dataset.opis, alert.id].filter(Boolean).join(' '));
    }
    (pola[0] ? pole(pola[0]) : przycisk)?.focus();
  }

  /** Pola też, bo tekst zmieniony w trakcie zapisu zginąłby bez śladu. */
  function zajety(tak: boolean) {
    for (const p of wszystkie()) p.disabled = tak;
    przycisk.disabled = tak;
    przycisk.textContent = tak ? wTrakcie : napis;
  }

  const blokada = jednoNaRaz(async () => {
    wyczysc();
    const pola = new FormData(formularz);
    const blad = sprawdz(pola);
    if (blad) {
      pokaz(blad);
      return false;
    }
    zajety(true);
    let wynik: Awaited<ReturnType<Opcje['wyslij']>>;
    try {
      wynik = await wyslij(pola);
    } catch (nieoczekiwany) {
      zajety(false);
      throw nieoczekiwany;
    }
    if (typeof wynik === 'string') {
      location.assign(wynik);
      return true;
    }
    zajety(false);
    if (wynik) pokaz(wynik);
    // Zablokowane pole straciło fokus, więc klawiatura wróciłaby na początek strony.
    else if (!formularz.hidden && document.activeElement === document.body) przycisk.focus();
    return false;
  });

  formularz.addEventListener('submit', (e) => {
    e.preventDefault();
    void blokada.uruchom();
  });
  // Przycisk „Wstecz” może przywrócić stronę z zablokowanym formularzem.
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    zajety(false);
    blokada.odblokuj();
  });
  formularz.hidden = false;
  return { pokaz, wyczysc };
}

export const tekstPola = (pola: FormData, nazwa: string) => {
  const w = pola.get(nazwa);
  return typeof w === 'string' ? w : '';
};
