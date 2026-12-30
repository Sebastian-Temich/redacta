import {
  czyKontoPanelu, czyPaczkaListWersji2, czyUprawnienia, type KontoPanelu, type PaczkaListWersji2, type Uprawnienia,
} from '@redacta/kontrakt';

export interface Tokeny {
  token: string;
  token_odnowienia: string;
  /** Adres konta do ekranów „Potwierdź e-mail” i „Konto czeka na dostęp”. */
  email: string;
}

type Magazyn = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const DOBA_MS = 24 * 60 * 60 * 1000;
const WAZNOSC_KODU_MS = 15 * 60 * 1000;

/**
 * Pamięć panelu na komputerze, wspólna dla otwartych dokumentów (W-03). `partycja` to przedrostek z Office:
 * w przeglądarkach, które dzielą pamięć na witryny, bez niego panel nie znalazłby swoich danych.
 */
export function utworzPamiec(partycja: string, magazyn: () => Magazyn, teraz: () => number = Date.now) {
  // Gdy Word nie pozwala zapisywać, sesja działa do zamknięcia panelu.
  const zapas = new Map<string, string>();
  const pelny = (nazwa: string) => `${partycja}redacta-${nazwa}`;

  function czytaj(nazwa: string): unknown {
    let zapis = zapas.get(nazwa) ?? null;
    try {
      zapis ??= magazyn().getItem(pelny(nazwa));
      return zapis === null ? undefined : JSON.parse(zapis);
    } catch {
      return undefined;
    }
  }
  function zapisz(nazwa: string, wartosc: unknown) {
    const zapis = JSON.stringify(wartosc);
    try {
      magazyn().setItem(pelny(nazwa), zapis);
      zapas.delete(nazwa);
    } catch {
      zapas.set(nazwa, zapis);
    }
  }
  function usun(nazwa: string) {
    zapas.delete(nazwa);
    try {
      magazyn().removeItem(pelny(nazwa));
    } catch {
      /* nie było czego usuwać */
    }
  }
  /** Zegar cofnięty przez użytkownika nie przedłuża ważności zapisu. */
  const mlodszeNiz = (kiedy: unknown, limit: number) => {
    const wiek = typeof kiedy === 'number' ? teraz() - kiedy : -1;
    return wiek >= 0 && wiek <= limit;
  };

  return {
    /** Klucz tokenów, po którym drugi panel poznaje zalogowanie i wylogowanie. */
    kluczSesji: pelny('sesja'),

    tokeny(): Tokeny | undefined {
      const t = czytaj('sesja') as Partial<Tokeny> | undefined;
      const poprawne = [t?.token, t?.token_odnowienia, t?.email].every((w) => typeof w === 'string');
      return poprawne ? (t as Tokeny) : undefined;
    },
    zapiszTokeny: ({ token, token_odnowienia, email }: Tokeny) => zapisz('sesja', { token, token_odnowienia, email }),

    /** Koniec sesji. Znacznik komputera zostaje, więc kolejne logowanie nie wymaga kodu. */
    zakoncz() {
      usun('sesja');
      usun('uprawnienia');
      usun('listy');
      usun('konto');
      usun('kod');
    },

    /** Losowy znacznik komputera; serwer trzyma jego skrót. Wyczyszczona pamięć oznacza nowy komputer. */
    urzadzenie(): string {
      const zapisany = czytaj('urzadzenie');
      if (typeof zapisany === 'string') return zapisany;
      const nowy = crypto.randomUUID();
      zapisz('urzadzenie', nowy);
      return nowy;
    },

    zapiszUprawnienia: (uprawnienia: Uprawnienia) => zapisz('uprawnienia', { kiedy: teraz(), uprawnienia }),
    /** Po odmowie dostępu znikają też reguły list i dane konta. */
    usunUprawnienia() {
      usun('uprawnienia');
      usun('listy');
      usun('konto');
    },
    /** Ostatnia odpowiedź serwera, nie starsza niż 24 godziny (W-03 R5). */
    uprawnienia(): Uprawnienia | undefined {
      const z = czytaj('uprawnienia') as { kiedy?: unknown; uprawnienia?: unknown } | undefined;
      return z && mlodszeNiz(z.kiedy, DOBA_MS) && czyUprawnienia(z.uprawnienia) ? z.uprawnienia : undefined;
    },

    zapiszListy: (paczka: PaczkaListWersji2) => zapisz('listy', { kiedy: teraz(), paczka }),
    /** Reguły list do pracy bez sieci, nie starsze niż 24 godziny (W-07). Paczka sprzed wersji 2 nie ma rodzaju, więc odpada. */
    listy(): PaczkaListWersji2 | undefined {
      const z = czytaj('listy') as { kiedy?: unknown; paczka?: unknown } | undefined;
      return z && mlodszeNiz(z.kiedy, DOBA_MS) && czyPaczkaListWersji2(z.paczka) ? z.paczka : undefined;
    },

    zapiszKonto: (konto: KontoPanelu) => zapisz('konto', { kiedy: teraz(), konto }),
    /** Dane „Mojego konta” na czas bez połączenia, nie starsze niż 24 godziny, tak jak dostęp (W-13). */
    konto(): { kiedy: number; konto: KontoPanelu } | undefined {
      const z = czytaj('konto') as { kiedy?: unknown; konto?: unknown } | undefined;
      return z && mlodszeNiz(z.kiedy, DOBA_MS) && czyKontoPanelu(z.konto) ? { kiedy: z.kiedy as number, konto: z.konto } : undefined;
    },

    zapiszWyslanieKodu: (email: string) => zapisz('kod', { kiedy: teraz(), email }),
    /** Czy kod z wiadomości nadal jest ważny. Nowy unieważniłby go, gdy użytkownik zamknął panel, żeby go przeczytać. */
    kodWyslany(email: string): boolean {
      const k = czytaj('kod') as { kiedy?: unknown; email?: unknown } | undefined;
      return k !== undefined && k.email === email && mlodszeNiz(k.kiedy, WAZNOSC_KODU_MS);
    },
  };
}

export type Pamiec = ReturnType<typeof utworzPamiec>;
