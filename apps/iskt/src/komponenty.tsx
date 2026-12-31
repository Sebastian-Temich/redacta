import type { StanLicencji } from '@redacta/kontrakt';
import {
  useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode,
} from 'react';
import { zadanie } from './api.ts';
import { BLAD_ODCZYTU, STANY_LICENCJI, trescBledu, type TrescBledu } from './komunikaty.ts';
import { pobierz, zapamietane } from './pamiec.ts';

export type Wynik = { rodzaj: 'sukces' | 'uwaga'; tekst: string } | ({ rodzaj: 'blad' } & TrescBledu);

export const sukces = (tekst: string): Wynik => ({ rodzaj: 'sukces', tekst });
export const uwaga = (tekst: string): Wynik => ({ rodzaj: 'uwaga', tekst });

interface StanDanych<T> {
  sciezka: string | undefined;
  dane?: T | undefined;
  blad?: string;
  /** `dane` odczytano po otwarciu tego miejsca. Bez tego są zapamiętane i trwa ich odświeżanie albo się nie udało. */
  swieze: boolean;
}
const zPamieci = <T,>(sciezka: string | undefined): StanDanych<T> =>
  ({ sciezka, dane: sciezka ? zapamietane<T>(sciezka) : undefined, swieze: false });

/**
 * Dane z API. Od razu oddaje ostatnio zapamiętane i odświeża je w tle; formularz edycji czeka na `swieze`. Przy zmianie
 * adresu odpowiedź na poprzednie zapytanie jest pomijana. Po nieudanym odświeżeniu poprzednie dane zostają obok `blad`,
 * żeby nie zniknęła strona z komunikatem o zapisie i wpisaną treścią. Bez adresu nic nie pobiera.
 */
export function useDane<T>(sciezka: string | undefined) {
  const [stan, ustaw] = useState(() => zPamieci<T>(sciezka));
  if (stan.sciezka !== sciezka) ustaw(zPamieci(sciezka));
  const numer = useRef(0);
  /** Odświeża i oddaje odczytane dane; po awarii `undefined`. */
  const wczytaj = useCallback(async (): Promise<T | undefined> => {
    const moj = ++numer.current;
    if (!sciezka) return undefined;
    try {
      const dane = await pobierz(sciezka, () => zadanie<T>('GET', sciezka));
      if (moj === numer.current) ustaw({ sciezka, dane, swieze: true });
      return dane;
    } catch (blad) {
      if (moj === numer.current) {
        const { tekst } = trescBledu(blad, BLAD_ODCZYTU);
        ustaw((s) => (s.sciezka === sciezka ? { ...s, blad: tekst } : s));
      }
      return undefined;
    }
  }, [sciezka]);
  const odswiez = useCallback(async () => void (await wczytaj()), [wczytaj]);
  useEffect(() => {
    void odswiez();
  }, [odswiez]);
  return { dane: stan.dane, blad: stan.blad, swieze: stan.swieze, odswiez, wczytaj };
}
export type Dane<T> = ReturnType<typeof useDane<T>>;

/** Jeden zapis naraz: drugie kliknięcie przed odpowiedzią nic nie wysyła. */
export function useZapis(awaria?: string) {
  const [trwa, ustawTrwa] = useState(false);
  const [wynik, ustawWynik] = useState<Wynik>();
  const wToku = useRef(false);
  const zapisz = useCallback(async (praca: () => Promise<Wynik | undefined>) => {
    if (wToku.current) return false;
    wToku.current = true;
    ustawTrwa(true);
    ustawWynik(undefined);
    try {
      ustawWynik(await praca());
      return true;
    } catch (blad) {
      ustawWynik({ rodzaj: 'blad', ...trescBledu(blad, awaria) });
      return false;
    } finally {
      wToku.current = false;
      ustawTrwa(false);
    }
  }, [awaria]);
  return { trwa, wynik, ustawWynik, zapisz };
}
export type Zapis = ReturnType<typeof useZapis>;

/** Tekst błędu dla pola, którego dotyczą podane kody API. */
export const bladPola = ({ wynik }: Zapis, ...kody: string[]) =>
  wynik?.rodzaj === 'blad' && kody.includes(wynik.kod) ? wynik.tekst : undefined;

/** Wynik zapisu. Błędy z `kodyPol` pokazuje pole, więc tutaj ich nie ma. */
export function Komunikat({ zapis, kodyPol = [], odswiez }: { zapis: Zapis; kodyPol?: string[]; odswiez?: () => void }) {
  const { wynik } = zapis;
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Po udanym zapisie formularz albo przycisk może zniknąć, więc fokus przechodzi na wynik.
    if (wynik && wynik.rodzaj !== 'blad') ref.current?.focus();
  }, [wynik]);
  if (!wynik || (wynik.rodzaj === 'blad' && kodyPol.includes(wynik.kod))) return null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      className={`komunikat komunikat--${wynik.rodzaj}`}
      role={wynik.rodzaj === 'blad' ? 'alert' : 'status'}
    >
      <p>{wynik.tekst}</p>
      {wynik.rodzaj === 'blad' && wynik.odswiez && odswiez && (
        <button type="button" className="przycisk przycisk--drugi" onClick={odswiez}>
          Odśwież
        </button>
      )}
    </div>
  );
}

export function Ladowanie({ blad, ponow }: { blad: string | undefined; ponow: () => void }) {
  if (!blad) return <p role="status">Wczytujemy…</p>;
  return (
    <div className="komunikat komunikat--blad" role="alert">
      <p>{blad}</p>
      <button type="button" className="przycisk przycisk--drugi" onClick={ponow}>
        Spróbuj ponownie
      </button>
    </div>
  );
}

/** Nieudane odświeżenie strony, która ma już dane. Przyklejone u góry, bo zapisany formularz bywa daleko na dole. */
export function BladOdswiezenia({ blad, ponow }: { blad: string | undefined; ponow: () => void }) {
  return blad ? <div className="przyklejone"><Ladowanie blad={blad} ponow={ponow} /></div> : null;
}

interface WspolnePola {
  etykieta: string;
  blad?: string | undefined;
  podpowiedz?: string;
}

function usePole({ blad, podpowiedz }: Omit<WspolnePola, 'etykieta'>) {
  const id = useId();
  const opis = [blad && `${id}-blad`, podpowiedz && `${id}-opis`].filter(Boolean).join(' ');
  return {
    id,
    aria: { id, 'aria-invalid': blad ? true : undefined, 'aria-describedby': opis || undefined },
    opisy: (
      <>
        {podpowiedz && <p id={`${id}-opis`} className="pole__opis">{podpowiedz}</p>}
        {blad && <p id={`${id}-blad`} className="pole__blad" role="alert">{blad}</p>}
      </>
    ),
  };
}

export function Pole({ etykieta, blad, podpowiedz, ...reszta }: WspolnePola & ComponentProps<'input'>) {
  const { id, aria, opisy } = usePole({ blad, ...(podpowiedz ? { podpowiedz } : {}) });
  return (
    <div className="pole">
      <label htmlFor={id}>{etykieta}</label>
      <input {...reszta} {...aria} />
      {opisy}
    </div>
  );
}

export function Wybor({ etykieta, blad, podpowiedz, wspolnyOpis, children, ...reszta }: WspolnePola & {
  /** Identyfikator opisu, który dotyczy kilku pól naraz i stoi poza nimi. */
  wspolnyOpis?: string;
} & ComponentProps<'select'>) {
  const { id, aria, opisy } = usePole({ blad, ...(podpowiedz ? { podpowiedz } : {}) });
  const opis = [aria['aria-describedby'], wspolnyOpis].filter(Boolean).join(' ') || undefined;
  return (
    <div className="pole">
      <label htmlFor={id}>{etykieta}</label>
      <select {...reszta} {...aria} aria-describedby={opis}>{children}</select>
      {opisy}
    </div>
  );
}

export function PoleTekstowe({ etykieta, blad, podpowiedz, ...reszta }: WspolnePola & ComponentProps<'textarea'>) {
  const { id, aria, opisy } = usePole({ blad, ...(podpowiedz ? { podpowiedz } : {}) });
  return (
    <div className="pole">
      <label htmlFor={id}>{etykieta}</label>
      <textarea rows={3} {...reszta} {...aria} />
      {opisy}
    </div>
  );
}

export function Zaznaczenie({ etykieta, blad, podpowiedz, ...reszta }: WspolnePola & ComponentProps<'input'>) {
  const { id, aria, opisy } = usePole({ blad, ...(podpowiedz ? { podpowiedz } : {}) });
  return (
    <div className="zaznaczenie">
      <input type="checkbox" {...reszta} {...aria} />
      <label htmlFor={id}>{etykieta}</label>
      {opisy}
    </div>
  );
}

export function Zapisz({ trwa, children, wToku = 'Zapisujemy…' }: { trwa: boolean; children: ReactNode; wToku?: string }) {
  return (
    <button type="submit" className="przycisk" disabled={trwa}>
      {trwa ? wToku : children}
    </button>
  );
}

/**
 * Formularz wysyłany przez API. Od wysłania do końca `zapisz` (razem z odświeżeniem) wszystkie pola są zablokowane, bo
 * tekst wpisany w tym czasie zginąłby po wczytaniu danych albo zamknięciu. Po błędzie fokus trafia na pierwsze błędne pole.
 */
export function Formularz({ zapis, zablokowany = false, wyslij, children, ...reszta }: {
  zapis: Zapis;
  /** Trwa inna czynność na stronie, po której ten formularz może zniknąć albo wczytać się od nowa. */
  zablokowany?: boolean;
  wyslij: () => void;
  children: ReactNode;
} & Omit<ComponentProps<'form'>, 'onSubmit'>) {
  const ref = useRef<HTMLFormElement>(null);
  const oddajFokus = useRef<HTMLElement | null>(null);
  const { wynik, trwa } = zapis;
  const blokada = trwa || zablokowany;
  // Zablokowane pole traci fokus, więc na czas blokady przejmuje go formularz, a potem oddaje.
  useLayoutEffect(() => {
    const formularz = ref.current!;
    const aktywny = document.activeElement as HTMLElement | null;
    if (blokada) {
      // Safari nie daje fokusu klikniętemu przyciskowi, wtedy aktywne jest `body`.
      const przycisk = formularz.querySelector<HTMLElement>('[type="submit"]');
      const oddaj = aktywny === document.body ? (trwa ? przycisk : null) : formularz.contains(aktywny) ? aktywny : null;
      if (!oddaj) return;
      oddajFokus.current = oddaj;
      formularz.focus();
    } else if (oddajFokus.current) {
      // Komunikat o wyniku mógł już wziąć fokus.
      if (aktywny === formularz || aktywny === document.body) oddajFokus.current.focus();
      oddajFokus.current = null;
    }
  }, [blokada, trwa]);
  // Przed narysowaniem, żeby komunikat i fokus pojawiły się razem.
  useLayoutEffect(() => {
    if (wynik?.rodzaj === 'blad') ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [wynik]);
  return (
    <form
      {...reszta}
      ref={ref}
      method="post"
      noValidate
      aria-busy={blokada || undefined}
      // Tylko w trakcie blokady, żeby okno nie dawało formularzowi fokusu przy otwarciu.
      tabIndex={blokada ? -1 : undefined}
      onSubmit={(e) => {
        e.preventDefault();
        if (!blokada) wyslij();
      }}
    >
      <fieldset className="formularz__pola" role="presentation" disabled={blokada}>{children}</fieldset>
    </form>
  );
}

/** Okno modalne: przeglądarka zatrzymuje w nim fokus i oddaje go po zamknięciu. */
export function Okno({ tytul, zamknij, children }: { tytul: string; zamknij: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const okno = ref.current!;
    okno.showModal();
    return () => okno.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        zamknij();
      }}
      // Drugi Esc zamyka okno mimo preventDefault. Zamknięcie przez React nie ma tu nic do zrobienia.
      onClose={() => {
        if (ref.current?.open === false) zamknij();
      }}
    >
      <h2 id={id}>{tytul}</h2>
      {children}
    </dialog>
  );
}

export function Stan({ stan }: { stan: StanLicencji }) {
  return <span className={`stan stan--${stan}`}>{STANY_LICENCJI[stan]}</span>;
}

/** Tabela przewijana w poziomie na wąskim ekranie, dostępna z klawiatury. */
export function Tabela({ opis, naglowki, children }: { opis: string; naglowki: string[]; children: ReactNode }) {
  return (
    <div className="tabela" role="region" aria-label={opis} tabIndex={0}>
      <table>
        <thead>
          <tr>
            {naglowki.map((n) => (
              <th key={n} scope="col">{n}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
