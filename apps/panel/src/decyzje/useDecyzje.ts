import type { Decyzja, PowodPominiecia } from '@redacta/kontrakt';
import { useMemo, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { Odczyt } from '../odczyt/dokument.ts';
import { odczytaj } from '../odczyt/sprawdzenie.ts';
import type { Biezace } from '../sprawdzenie/kontekst.tsx';
import { bezKomentarzy, kotwicaPoZdaniu, porownaj, type PunktWyniku } from '../sprawdzenie/wynik.ts';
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

export function useDecyzje(
  word: DokumentWorda, kolejka: Zapis, ostatnie: RefObject<Biezace | undefined>,
  ustawBiezace: Dispatch<SetStateAction<Biezace | undefined>>,
) {
  const [praca, ustawPrace] = useState<Praca>();
  const wToku = useRef(false);

  const czynnosci = useMemo(() => {
    /** Zmiana w tym samym sprawdzeniu; nowe sprawdzenie nie dostaje decyzji z poprzedniego. */
    const zmien = (b: Biezace, zmiana: (teraz: Biezace) => Partial<Biezace>) =>
      ustawBiezace((teraz) => (teraz?.sprawdzenie === b.sprawdzenie ? { ...teraz, ...zmiana(teraz) } : teraz));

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

    /** Dokument po dodaniu albo usunięciu komentarza. Gdy zmienił go też użytkownik, skrót zostaje dawny (ADR-006). */
    async function odczytPoKomentarzu(b: Biezace, komentarze: string[]): Promise<Odczyt | undefined> {
      if (b.sprawdzenie.zakres !== 'dokument') return undefined;
      const nowy = await odczytaj(word);
      if (!nowy) return undefined;
      const zmienione = porownaj(b.punkty, b.sprawdzenie.odczyt, bezKomentarzy(nowy, komentarze));
      if (!zmienione) return nowy;
      zmien(b, () => ({ zmienione }));
      return undefined;
    }

    async function wykonaj(
      punkt: string, wstawianie: boolean, czynnosc: (b: Biezace) => Promise<BladDecyzji | undefined>,
    ): Promise<BladDecyzji | undefined> {
      const b = ostatnie.current;
      if (!b || wToku.current) return undefined;
      wToku.current = true;
      ustawPrace({ punkt, wstawianie });
      try {
        return await czynnosc(b);
      } finally {
        wToku.current = false;
        ustawPrace(undefined);
      }
    }

    /** Pominięcie i „Treść wystarcza”: decyzja jest dopiero, gdy serwer jej nie odrzucił. */
    const bezZmianyDokumentu = (punkt: string, tresc: Pick<PodjetaDecyzja, 'decyzja' | 'powod'>) =>
      wykonaj(punkt, false, async (b) => {
        const zapis = await zapisz(b, punkt, { ...tresc, zapis: 'trwa' });
        if (zapis === 'odrzucony') return 'zapis';
        ustawDecyzje(b, punkt, { ...tresc, zapis });
        return undefined;
      });

    return {
      wstaw: (punkt: PunktWyniku, wzor: string) =>
        wykonaj(punkt.id, true, async (b) => {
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

      skomentuj: (punkt: PunktWyniku, tresc: string) =>
        wykonaj(punkt.id, true, async (b) => {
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

      pomin: (punkt: string, powod?: PowodPominiecia) =>
        bezZmianyDokumentu(punkt, { decyzja: 'pominieto', ...(powod ? { powod } : {}) }),
      potwierdz: (punkt: string) => bezZmianyDokumentu(punkt, { decyzja: 'sprawdzone' }),

      cofnij: (punkt: string) =>
        wykonaj(punkt, false, async (b) => {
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
  }, [word, kolejka, ostatnie, ustawBiezace]);

  return useMemo(() => ({ praca, ...czynnosci }), [praca, czynnosci]);
}
export type Czynnosci = ReturnType<typeof useDecyzje>;
