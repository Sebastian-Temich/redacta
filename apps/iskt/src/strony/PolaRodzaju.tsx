/** Pola listy z W-19: sygnały przeglądu ogólnego oraz rozpoznanie i zastąpione punkty listy szczegółowej. */
import {
  LIMIT_FRAZ, SYGNALY_Z_FRAZAMI, type BladPola, type FrazyRozpoznania, type FrazySygnalu, type ListaKontrolna,
  type SygnalyListy, type SygnalZFrazami, type TrescListy, type WersjaListy,
} from '@redacta/kontrakt';
import { useId, type ReactNode } from 'react';
import { Ladowanie, Pole, PoleTekstowe, useDane, Wybor, type Dane } from '../komponenty.tsx';
import { BLEDY_PUNKTU, NAZWY_SYGNALOW, NIEZNANY_PUNKT,ROZPOZNANIE, SYGNALY_LISTY, zlaFraza } from '../komunikaty.ts';

/**
 * Punkty najnowszej niewycofanej wersji przeglądu ogólnego, także szkicu: z nimi baza porównuje zastąpione punkty.
 * `lista`: otwarta lista; sam przegląd ogólny nie zastępuje punktów, więc niczego nie pobiera.
 */
export function usePrzeglad(listy: Dane<ListaKontrolna[]>, lista: string) {
  const ogolna = listy.dane?.find((l) => l.rodzaj === 'ogolna');
  const numer = ogolna?.wersje.find((w) => w.stan !== 'wycofana')?.numer;
  const wersja = useDane<WersjaListy>(
    ogolna && numer && ogolna.id !== lista ? `/api/redakcja/listy/${ogolna.id}/wersje/${numer}` : undefined,
  );
  /** `undefined`: jeszcze nie wiadomo. */
  const punkty = !listy.dane ? undefined : numer ? wersja.dane?.tresc.punkty : [];
  return {
    punkty,
    blad: listy.blad ?? wersja.blad,
    odswiez: () => void Promise.all([listy.odswiez(), wersja.odswiez()]),
    nazwa: (id: string) =>
      punkty?.find((p) => p.id === id)?.nazwa ?? (punkty ? 'Punkt usunięty z przeglądu' : 'Punkt przeglądu'),
  };
}
export type Przeglad = ReturnType<typeof usePrzeglad>;

const frazy = (tekst: string) => tekst.split('\n');
export const bezPustych = (f: string[]) => f.map((x) => x.trim()).filter(Boolean);
const PUSTY_SYGNAL: FrazySygnalu = { minimum: 1, frazy: [] };
const PUSTE_ROZPOZNANIE: FrazyRozpoznania = { tytul: [], tresc: [] };

/** Treść do zapisu: bez pustych wierszy, a pola bez wartości znikają, bo lista bez rozpoznania nie ma tego pola. */
export function oczyscPolaRodzaju({ sygnaly, rozpoznanie, zastepuje, ...t }: TrescListy, ogolna: boolean): TrescListy {
  if (ogolna) {
    const sygnal = (s: SygnalZFrazami): FrazySygnalu => {
      const { minimum, frazy: f } = sygnaly?.[s] ?? PUSTY_SYGNAL;
      return { minimum, frazy: bezPustych(f) };
    };
    return { ...t, sygnaly: { dane: sygnal('dane'), przetwarzanie: sygnal('przetwarzanie'), ai: sygnal('ai') } };
  }
  const tytul = bezPustych(rozpoznanie?.tytul ?? []);
  const tresc = bezPustych(rozpoznanie?.tresc ?? []);
  return {
    ...t,
    ...(tytul.length + tresc.length > 0 ? { rozpoznanie: { tytul, tresc } } : {}),
    ...(zastepuje?.length ? { zastepuje } : {}),
  };
}

function bladFraz(pole: string, wpisane: string[], bledy: BladPola[], brak: string, malo = brak): string | undefined {
  const blad = bledy.find((b) => b.pole === pole || b.pole.startsWith(`${pole}[`));
  if (!blad) return undefined;
  const nr = /\[(\d+)\]$/.exec(blad.pole)?.[1];
  if (nr === undefined) return blad.kod === 'brak' ? brak : wpisane.length > LIMIT_FRAZ ? `Zostaw najwyżej ${LIMIT_FRAZ} fraz.` : malo;
  const fraza = wpisane[Number(nr)]!;
  if (blad.kod === 'powtorzone') return `Fraza „${fraza}” się powtarza. Zostaw ją raz.`;
  if (pole === 'rozpoznanie.tytul' && fraza.includes('*')) return `Usuń gwiazdkę z frazy „${fraza}”. Frazy z tytułu jej nie mają.`;
  return zlaFraza(fraza);
}

/** Komunikaty według pola treści. Liczone przy zapisie, bo numery fraz dotyczą treści z tej chwili. */
export function komunikatyRodzaju(t: TrescListy, bledy: BladPola[]): Record<string, string | undefined> {
  const komunikaty: Record<string, string | undefined> = {};
  for (const s of SYGNALY_Z_FRAZAMI) {
    const pole = `sygnaly.${s}`;
    komunikaty[`${pole}.frazy`] = bladFraz(`${pole}.frazy`, t.sygnaly?.[s].frazy ?? [], bledy, BLEDY_PUNKTU.frazy!);
    if (bledy.some((b) => b.pole === `${pole}.minimum`)) komunikaty[`${pole}.minimum`] = SYGNALY_LISTY.bladMinimum;
  }
  const { tytul, tresc } = t.rozpoznanie ?? PUSTE_ROZPOZNANIE;
  komunikaty['rozpoznanie.tytul'] = bladFraz('rozpoznanie.tytul', tytul, bledy, ROZPOZNANIE.brakTytulu);
  komunikaty['rozpoznanie.tresc'] = bladFraz('rozpoznanie.tresc', tresc, bledy, ROZPOZNANIE.maloTresci);
  return komunikaty;
}

function Sekcja({ tytul, opis, children }: { tytul: string; opis: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{tytul}</h2>
      <p>{opis}</p>
      {children}
    </section>
  );
}

interface WlasciwosciPol {
  tresc: TrescListy;
  zmien: (t: TrescListy) => void;
  komunikaty: Record<string, string | undefined>;
}

export function PolaSygnalow({ tresc, zmien, komunikaty }: WlasciwosciPol) {
  const sygnaly: SygnalyListy = tresc.sygnaly ?? { dane: PUSTY_SYGNAL, przetwarzanie: PUSTY_SYGNAL, ai: PUSTY_SYGNAL };
  return (
    <Sekcja tytul={SYGNALY_LISTY.tytul} opis={SYGNALY_LISTY.opis}>
      <div className="siatka">
        {SYGNALY_Z_FRAZAMI.map((s) => {
          const { minimum, frazy: wpisane } = sygnaly[s];
          const ustaw = (z: Partial<FrazySygnalu>) => zmien({ ...tresc, sygnaly: { ...sygnaly, [s]: { ...sygnaly[s], ...z } } });
          return (
            <fieldset key={s}>
              <legend>{NAZWY_SYGNALOW[s]}</legend>
              <PoleTekstowe
                etykieta={SYGNALY_LISTY.frazy}
                rows={6}
                value={wpisane.join('\n')}
                onChange={(e) => ustaw({ frazy: frazy(e.target.value) })}
                blad={komunikaty[`sygnaly.${s}.frazy`]}
              />
              <Pole
                etykieta={SYGNALY_LISTY.minimum}
                type="number"
                min={1}
                max={LIMIT_FRAZ}
                podpowiedz={SYGNALY_LISTY.opisMinimum}
                // Puste pole to NaN, które schemat odrzuca jak każdą złą liczbę.
                value={Number.isNaN(minimum) ? '' : minimum}
                onChange={(e) => ustaw({ minimum: e.target.value === '' ? NaN : Number(e.target.value) })}
                blad={komunikaty[`sygnaly.${s}.minimum`]}
              />
            </fieldset>
          );
        })}
      </div>
    </Sekcja>
  );
}

export function PolaRozpoznania({ tresc, zmien, komunikaty, przeglad, bladZastapionych }: WlasciwosciPol & {
  przeglad: Przeglad;
  /** Odmowa API, gdy punkt zniknął z przeglądu po otwarciu strony. */
  bladZastapionych: string | undefined;
}) {
  const rozpoznanie = tresc.rozpoznanie ?? PUSTE_ROZPOZNANIE;
  const wybrane = tresc.zastepuje ?? [];
  const { punkty } = przeglad;
  const nieznane = punkty !== undefined && wybrane.some((id) => !punkty.some((p) => p.id === id));
  const ustaw = (z: Partial<FrazyRozpoznania>) => zmien({ ...tresc, rozpoznanie: { ...rozpoznanie, ...z } });
  const pusto = bezPustych([...rozpoznanie.tytul, ...rozpoznanie.tresc]).length === 0;
  return (
    <Sekcja tytul={ROZPOZNANIE.tytul} opis={ROZPOZNANIE.opis}>
      {pusto && <p>{ROZPOZNANIE.pusto}</p>}
      <div className="siatka">
        <PoleTekstowe
          etykieta={ROZPOZNANIE.frazyTytulu}
          rows={6}
          podpowiedz={`${ROZPOZNANIE.opisTytulu} Każda fraza w osobnym wierszu.`}
          value={rozpoznanie.tytul.join('\n')}
          onChange={(e) => ustaw({ tytul: frazy(e.target.value) })}
          blad={komunikaty['rozpoznanie.tytul']}
        />
        <PoleTekstowe
          etykieta={ROZPOZNANIE.frazyTresci}
          rows={6}
          podpowiedz={`${ROZPOZNANIE.opisTresci} Każda fraza w osobnym wierszu.`}
          value={rozpoznanie.tresc.join('\n')}
          onChange={(e) => ustaw({ tresc: frazy(e.target.value) })}
          blad={komunikaty['rozpoznanie.tresc']}
        />
        <div className="punkt">
          <Wybor
            etykieta={ROZPOZNANIE.zastapione}
            podpowiedz={ROZPOZNANIE.opisZastapionych}
            value=""
            onChange={(e) => e.target.value && zmien({ ...tresc, zastepuje: [...wybrane, e.target.value] })}
            blad={nieznane ? NIEZNANY_PUNKT :bladZastapionych}
          >
            <option value="">{!punkty ? 'Wczytujemy…' : punkty.length ? 'Wybierz' : 'Przegląd ogólny nie ma jeszcze punktów'}</option>
            {punkty?.filter((p) => !wybrane.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.nazwa}</option>)}
          </Wybor>
          {przeglad.blad && <Ladowanie blad={przeglad.blad} ponow={przeglad.odswiez} />}
          {wybrane.length > 0 && (
            <ul className="wybrane" aria-label="Wybrane punkty przeglądu">
              {wybrane.map((id) => (
                <li key={id}>
                  {przeglad.nazwa(id)}{' '}
                  <button
                    type="button"
                    className="link"
                    aria-label={`Usuń punkt przeglądu: ${przeglad.nazwa(id)}`}
                    onClick={() => zmien({ ...tresc, zastepuje: wybrane.filter((x) => x !== id) })}
                  >
                    Usuń
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Sekcja>
  );
}
