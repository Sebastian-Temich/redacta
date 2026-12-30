import type { Decyzja, PowodPominiecia } from '@redacta/kontrakt';
import { useMemo, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { Odczyt } from '../odczyt/dokument.ts';
import { odczytaj } from '../odczyt/sprawdzenie.ts';
import type { Biezace, Wynik } from '../sprawdzenie/kontekst.tsx';
import { bezKomentarzy, kotwicaPoZdaniu, porownaj, zeZmianami, type PunktWyniku } from '../sprawdzenie/wynik.ts';
import type { WynikZapisu, Zapis } from '../sprawdzenie/zapis.ts';
import { kodBledu, ZMIENIONE_RECZNIE, type DokumentWorda } from '../word/interfejs.ts';
import type { BladDecyzji } from './teksty.ts';

/** Decyzja przy punkcie, tylko w pamięci panelu. Na serwer idzie sama decyzja z powodem. */
export interface PodjetaDecyzja {
  decyzja: Decyzja;
  powod?: PowodPominiecia;
  /** Co Redacta dodała do dokumentu, żeby cofnąć tylko to (W-11/R4). */
  slad?: { co: 'zapis'; tresc: string; zakladka: string } | { co: 'komentarz'; tresc: string; id: string };
  zapis: 'trwa' | WynikZapisu;
}
export type Decyzje = Readonly<Record<string, PodjetaDecyzja>>;

/** Trwająca czynność. Jedna w całym panelu, więc podwójne kliknięcie i drugi ekran nie zaczną następnej. */
export interface Praca {
  lista: string;
  punkt: string;
  wstawianie: boolean;
}

export const komentarzeRedacty = (decyzje: Decyzje) =>
  Object.values(decyzje).flatMap(({ slad }) => (slad?.co === 'komentarz' ? [slad.tresc] : []));

const bez = (decyzje: Decyzje, punkt: string): Decyzje =>
  Object.fromEntries(Object.entries(decyzje).filter(([id]) => id !== punkt));

/** Sam kod błędu, bez treści; nic nie idzie na serwer. */
function zapiszBlad(blad: unknown): string {
  const kod = kodBledu(blad);
  console.error(JSON.stringify({ zdarzenie: 'word.blad', kod }));
  return kod;
}

/** `lista` w czynnościach wskazuje część wyniku, bo punkty dwóch list mogą mieć ten sam identyfikator. */
export function useDecyzje(
  word: DokumentWorda, kolejka: Zapis, ostatni: RefObject<Wynik | undefined>,
  ustawWynik: Dispatch<SetStateAction<Wynik | undefined>>,
) {
  const [praca, ustawPrace] = useState<Praca>();
  const wToku = useRef(false);

  const czynnosci = useMemo(() => {
    /** Zmiana w tym samym sprawdzeniu; nowe sprawdzenie nie dostaje decyzji z poprzedniego. */
    const zmienCzesci = (b: Biezace, zmiana: (czesci: Biezace[]) => Biezace[]) =>
      ustawWynik((teraz) =>
        teraz?.czesci.some((c) => c.id === b.id) ? { ...teraz, czesci: zmiana(teraz.czesci) } : teraz,
      );
    const zmien = (b: Biezace, zmiana: (teraz: Biezace) => Partial<Biezace>) =>
      zmienCzesci(b, (czesci) => czesci.map((c) => (c.id === b.id ? { ...c, ...zmiana(c) } : c)));

    const ustawDecyzje = (b: Biezace, punkt: string, decyzja: PodjetaDecyzja | undefined) =>
      zmien(b, ({ decyzje }) => ({ decyzje: decyzja ? { ...decyzje, [punkt]: decyzja } : bez(decyzje, punkt) }));

    /** Kończy się po pierwszej próbie, a wynik późniejszych sam trafia do decyzji. */
    const zapisz = (b: Biezace, punkt: string, decyzja: PodjetaDecyzja | undefined, odczyt?: Odczyt) =>
      new Promise<WynikZapisu>((gotowe) => {
        if (b.id === undefined) return gotowe('odrzucony');
        const { powod } = decyzja ?? {};
        const tresc = { decyzja: decyzja?.decyzja ?? null, ...(powod ? { powod } : {}) };
        kolejka.decyzja(b.id, punkt, tresc, odczyt, (wynik) => {
          if (wynik === 'czeka') console.info(JSON.stringify({ zdarzenie: 'decyzja.kolejka' }));
          zmien(b, ({ decyzje }) => {
            const teraz = decyzje[punkt];
            // Decyzję można było już cofnąć albo zmienić.
            return teraz && teraz.decyzja === decyzja?.decyzja ? { decyzje: { ...decyzje, [punkt]: { ...teraz, zapis: wynik } } } : {};
          });
          gotowe(wynik);
        });
      });

    /**
     * Dokument po dodaniu albo usunięciu komentarza. Gdy zmienił go też użytkownik, skrót zostaje dawny (ADR-006).
     * `komentarze`: z tej części; te z drugiej części wyniku też dodała Redacta.
     */
    async function odczytPoKomentarzu(b: Biezace, komentarze: string[]): Promise<Odczyt | undefined> {
      if (b.sprawdzenie.zakres !== 'dokument') return undefined;
      const inne = ostatni.current?.czesci.filter((c) => c.id !== b.id) ?? [];
      const nowy = await odczytaj(word);
      if (!nowy) return undefined;
      const bezNaszych = bezKomentarzy(nowy, [...komentarze, ...inne.flatMap((c) => komentarzeRedacty(c.decyzje))]);
      if (!porownaj(b.punkty, b.sprawdzenie.odczyt, bezNaszych)) return nowy;
      zmienCzesci(b, (czesci) => zeZmianami(czesci, bezNaszych));
      return undefined;
    }

    async function wykonaj(
      lista: string, punkt: string, wstawianie: boolean, czynnosc: (b: Biezace) => Promise<BladDecyzji | undefined>,
    ): Promise<BladDecyzji | undefined> {
      const b = ostatni.current?.czesci.find((c) => c.sprawdzenie.lista.id === lista);
      if (!b || wToku.current) return undefined;
      wToku.current = true;
      ustawPrace({ lista, punkt, wstawianie });
      try {
        return await czynnosc(b);
      } finally {
        wToku.current = false;
        ustawPrace(undefined);
      }
    }

    /** Pominięcie i „Treść wystarcza”: decyzja jest dopiero, gdy serwer jej nie odrzucił. */
    const bezZmianyDokumentu = (lista: string, punkt: string, tresc: Pick<PodjetaDecyzja, 'decyzja' | 'powod'>) =>
      wykonaj(lista, punkt, false, async (b) => {
        const zapis = await zapisz(b, punkt, { ...tresc, zapis: 'trwa' });
        if (zapis === 'odrzucony') return 'zapis';
        ustawDecyzje(b, punkt, { ...tresc, zapis });
        return undefined;
      });

    return {
      wstaw: (lista: string, punkt: PunktWyniku, wzor: string) =>
        wykonaj(lista, punkt.id, true, async (b) => {
          const kotwica = kotwicaPoZdaniu(b.sprawdzenie.odczyt, punkt.miejsca);
          const tresc = kotwica === undefined ? wzor : ` ${wzor}`;
          // Nazwa zakładki w Wordzie ma do 40 znaków, a z podkreśleniem na początku jest ukryta.
          const zakladka = `_R${crypto.randomUUID().replaceAll('-', '')}`;
          let blad: BladDecyzji | undefined;
          try {
            await word.wstawZapis(tresc, kotwica, zakladka);
          } catch (b2) {
            const kod = zapiszBlad(b2);
            if (kod === 'nie_znaleziono_tekstu') {
              zmien(b, ({ zmienione }) => ({ zmienione: new Set([...(zmienione ?? []), punkt.id]) }));
              return 'zmieniony';
            }
            if (kod === 'AccessDenied') return 'chroniony';
            if (kod === 'zapis_pozostal') return 'pozostal';
            // Zapis jest w dokumencie, tylko śledzenie zmian ma inne ustawienie.
            if (kod !== 'tryb_nieprzywrocony') return 'wstawienie';
            blad = 'tryb';
          }
          const decyzja: PodjetaDecyzja = { decyzja: 'wstawiono', slad: { co: 'zapis', tresc, zakladka }, zapis: 'trwa' };
          ustawDecyzje(b, punkt.id, decyzja);
          // Tekst wstawiony w śledzonej zmianie nie należy do odczytu, więc skrót dokumentu się nie zmienia.
          await zapisz(b, punkt.id, decyzja);
          return blad;
        }),

      skomentuj: (lista: string, punkt: PunktWyniku, tresc: string) =>
        wykonaj(lista, punkt.id, true, async (b) => {
          const kotwica = kotwicaPoZdaniu(b.sprawdzenie.odczyt, punkt.miejsca);
          let id: string;
          try {
            id = await word.dodajKomentarz(tresc, kotwica);
          } catch (blad) {
            const kod = zapiszBlad(blad);
            return kod === 'AccessDenied' ? 'chroniony' : 'komentarz';
          }
          const decyzja: PodjetaDecyzja = { decyzja: 'komentarz', slad: { co: 'komentarz', tresc, id }, zapis: 'trwa' };
          ustawDecyzje(b, punkt.id, decyzja);
          const odczyt = await odczytPoKomentarzu(b, [...komentarzeRedacty(b.decyzje), tresc]);
          await zapisz(b, punkt.id, decyzja, odczyt);
          return undefined;
        }),

      pomin: (lista: string, punkt: string, powod?: PowodPominiecia) =>
        bezZmianyDokumentu(lista, punkt, { decyzja: 'pominieto', ...(powod ? { powod } : {}) }),
      potwierdz: (lista: string, punkt: string) => bezZmianyDokumentu(lista, punkt, { decyzja: 'sprawdzone' }),

      cofnij: (lista: string, punkt: string) =>
        wykonaj(lista, punkt, false, async (b) => {
          const slad = b.decyzje[punkt]?.slad;
          let blad: BladDecyzji | undefined;
          try {
            if (slad?.co === 'zapis') await word.cofnijZapis(slad.tresc, slad.zakladka);
            if (slad?.co === 'komentarz') await word.usunKomentarz(slad.tresc, slad.id);
          } catch (b2) {
            if (!ZMIENIONE_RECZNIE.includes(zapiszBlad(b2))) return 'cofniecie';
            // Tekst jest już użytkownika. Decyzja znika, a panel mówi, co zrobić z resztą.
            blad = slad?.co === 'zapis' ? 'recznieZapis' : 'recznieKomentarz';
          }
          ustawDecyzje(b, punkt, undefined);
          const odczyt =
            slad?.co === 'komentarz' && !blad
              ? await odczytPoKomentarzu(b, komentarzeRedacty(bez(b.decyzje, punkt)))
              : undefined;
          const zapis = await zapisz(b, punkt, undefined, odczyt);
          return blad ?? (zapis === 'odrzucony' ? 'zapis' : undefined);
        }),
    };
  }, [word, kolejka, ostatni, ustawWynik]);

  return useMemo(() => ({ praca, ...czynnosci }), [praca, czynnosci]);
}
export type Czynnosci = ReturnType<typeof useDecyzje>;
