import {
  bledyTresciListy, RODZAJE_PUNKTU, SYGNALY, WAGI, WAGI_OGOLNEJ, type BladPola, type PunktListy, type Regulacja,
  type RodzajPunktu, type Sygnal, type SzkicDane, type TrescListy, type Waga, type WersjaListy,
} from '@redacta/kontrakt';
import { useEffect, useId, useState } from 'react';
import { BladZadania, zadanie } from '../api.ts';
import {
  bladPola, Formularz, Komunikat, Pole, PoleTekstowe, sukces, useDane, Wybor, Zapisz, type Zapis,
} from '../komponenty.tsx';
import {
  BEZ_KRYTYCZNYCH, BLEDY_PUNKTU, data, dzisWWarszawie, NAZWY_RODZAJOW, NAZWY_SYGNALOW, NAZWY_WAG, OPIS_RODZAJU_PUNKTU, zlaFraza,
} from '../komunikaty.ts';
import {
  bezPustych, komunikatyRodzaju, oczyscPolaRodzaju, PolaRozpoznania, PolaSygnalow, type Przeglad,
} from './PolaRodzaju.tsx';
import { POLA_PUNKTU, roznice, zmienione, type Roznica } from './roznice.ts';

/** Etykiety przepisów według identyfikatora. */
export function usePrzepisy() {
  const { dane } = useDane<Regulacja[]>('/api/redakcja/regulacje');
  const przepisy = (dane ?? []).flatMap((r) =>
    r.przepisy.map((p) => ({ ...p, nazwa: `${p.oznaczenie}, ${r.nazwa}`, opis: `${p.oznaczenie}, ${r.nazwa} (od ${data(p.od)}${p.do ? ` do ${data(p.do)}` : ''})` })),
  );
  return { przepisy, opis: (id: string) => przepisy.find((p) => p.id === id)?.opis ?? 'przepis' };
}

/** Bez pustych wierszy fraz i pustego wzoru, które formularz trzyma w trakcie pisania. */
function oczysc(t: TrescListy, ogolna: boolean): TrescListy {
  return {
    ...oczyscPolaRodzaju(t, ogolna),
    punkty: t.punkty.map(({ wzor, ...p }) => ({ ...p, frazy: bezPustych(p.frazy), ...(wzor?.trim() ? { wzor } : {}) })),
  };
}

/** Co najmniej jeden przepis na punkt: schemat go nie wymaga, bo lista z repo nie zna przepisów z bazy. */
function bledySzkicu(t: TrescListy, ogolna: boolean): BladPola[] {
  const bezPrzepisu = t.punkty.flatMap((p, i): BladPola[] =>
    p.przepisy?.length ? [] : [{ pole: `punkty[${i}].przepisy`, kod: 'brak' }],
  );
  return [...bledyTresciListy(t, ogolna ? 'ogolna' : 'szczegolowa'), ...bezPrzepisu];
}

function trescBleduPola(pole: string, bledy: BladPola[], punkt: PunktListy): string | undefined {
  const blad = bledy.find((b) => b.pole === pole || b.pole.startsWith(`${pole}[`));
  if (!blad) return undefined;
  const fraza = /^frazy\[(\d+)\]$/.exec(blad.pole);
  if (fraza) return zlaFraza(punkt.frazy[Number(fraza[1])]!);
  // Schemat nie odróżnia tu wagi krytycznej od niewybranej.
  if (pole === 'waga' && punkt.waga === 'krytyczny') return BEZ_KRYTYCZNYCH;
  return BLEDY_PUNKTU[pole];
}

function FormularzPunktu({ punkt, ogolna, zmien, usun, bledy, przepisy }: {
  punkt: PunktListy;
  ogolna: boolean;
  zmien: (p: PunktListy) => void;
  usun: () => void;
  bledy: BladPola[];
  przepisy: ReturnType<typeof usePrzepisy>;
}) {
  const wybrane = punkt.przepisy ?? [];
  const blad = (pole: string) => trescBleduPola(pole, bledy, punkt);
  const przyszle = przepisy.przepisy.filter((p) => wybrane.includes(p.id)).map((p) => p.od);
  const start = przyszle.length > 0 ? przyszle.sort().at(-1)! : '';
  const opisRodzaju = useId();
  return (
    <div className="punkt" role="group" aria-label={punkt.nazwa || 'Nowy punkt'}>
      <Pole
        etykieta={POLA_PUNKTU.nazwa}
        maxLength={120}
        value={punkt.nazwa}
        onChange={(e) => zmien({ ...punkt, nazwa: e.target.value })}
        blad={blad('nazwa')}
      />
      {ogolna && (
        <>
          <div className="siatka">
            <Wybor
              etykieta={POLA_PUNKTU.rodzaj}
              wspolnyOpis={opisRodzaju}
              value={punkt.rodzaj ?? ''}
              onChange={(e) => zmien({ ...punkt, rodzaj: e.target.value as RodzajPunktu })}
              blad={blad('rodzaj')}
            >
              <option value="" disabled>Wybierz</option>
              {RODZAJE_PUNKTU.map((r) => <option key={r} value={r}>{NAZWY_RODZAJOW[r]}</option>)}
            </Wybor>
            <Wybor
              etykieta={POLA_PUNKTU.sygnal}
              wspolnyOpis={opisRodzaju}
              value={punkt.sygnal ?? ''}
              onChange={(e) => zmien({ ...punkt, sygnal: e.target.value as Sygnal })}
              blad={blad('sygnal')}
            >
              <option value="" disabled>Wybierz</option>
              {SYGNALY.map((s) => <option key={s} value={s}>{NAZWY_SYGNALOW[s]}</option>)}
            </Wybor>
          </div>
          <p id={opisRodzaju} className="pole__opis">{OPIS_RODZAJU_PUNKTU}</p>
        </>
      )}
      <PoleTekstowe
        etykieta={POLA_PUNKTU.pytanie}
        maxLength={500}
        value={punkt.pytanie}
        onChange={(e) => zmien({ ...punkt, pytanie: e.target.value })}
        blad={blad('pytanie')}
      />
      <Wybor
        etykieta="Dodaj przepis"
        value=""
        podpowiedz={start > dzisWWarszawie() ? `Przepis obowiązuje od ${data(start)}. Do tego dnia punkt nie wpływa na wynik.` : ''}
        onChange={(e) => {
          const p = przepisy.przepisy.find((x) => x.id === e.target.value);
          if (p) zmien({ ...punkt, przepisy: [...wybrane, p.id], podstawa: punkt.podstawa || p.nazwa });
        }}
        blad={blad('przepisy')}
      >
        <option value="">{przepisy.przepisy.length ? 'Wybierz' : 'Najpierw dodaj przepis w zakładce Przepisy'}</option>
        {przepisy.przepisy.filter((p) => !wybrane.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.opis}</option>)}
      </Wybor>
      {wybrane.length > 0 && (
        <ul className="wybrane" aria-label="Przepisy punktu">
          {wybrane.map((id) => (
            <li key={id}>
              {przepisy.opis(id)}{' '}
              <button
                type="button"
                className="link"
                aria-label={`Usuń przepis: ${przepisy.opis(id)}`}
                onClick={() => zmien({ ...punkt, przepisy: wybrane.filter((x) => x !== id) })}
              >
                Usuń
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="siatka">
        <Pole
          etykieta={POLA_PUNKTU.podstawa}
          maxLength={500}
          podpowiedz="Tak podstawę zobaczy klient w Wordzie."
          value={punkt.podstawa}
          onChange={(e) => zmien({ ...punkt, podstawa: e.target.value })}
          blad={blad('podstawa')}
        />
        <Wybor
          etykieta={POLA_PUNKTU.waga}
          value={punkt.waga}
          onChange={(e) => zmien({ ...punkt, waga: e.target.value as Waga })}
          blad={blad('waga')}
        >
          <option value="" disabled>Wybierz</option>
          {(ogolna ? WAGI_OGOLNEJ : WAGI).map((w) => <option key={w} value={w}>{NAZWY_WAG[w]}</option>)}
        </Wybor>
      </div>
      <PoleTekstowe
        etykieta={POLA_PUNKTU.frazy}
        rows={5}
        podpowiedz="Każda fraza w osobnym wierszu. Wystarczy, że w umowie jest jedna z nich. Gwiazdka na końcu słowa zastępuje dowolną końcówkę, np. naruszeni*."
        value={punkt.frazy.join('\n')}
        onChange={(e) => zmien({ ...punkt, frazy: e.target.value.split('\n') })}
        blad={blad('frazy')}
      />
      <PoleTekstowe
        etykieta={POLA_PUNKTU.warunek}
        rows={4}
        maxLength={4000}
        value={punkt.warunek}
        onChange={(e) => zmien({ ...punkt, warunek: e.target.value })}
        blad={blad('warunek')}
      />
      <PoleTekstowe
        etykieta={POLA_PUNKTU.wzor}
        rows={4}
        podpowiedz="Pole nieobowiązkowe."
        value={punkt.wzor ?? ''}
        onChange={(e) => zmien({ ...punkt, wzor: e.target.value })}
        blad={blad('wzor')}
      />
      <button type="button" className="link" onClick={usun}>Usuń punkt</button>
    </div>
  );
}

/** `stara` i `nowa`: podpisy przed wartościami, np. „Było” i „Jest”. */
export function OpisRoznic({ rozne, stara, nowa }: { rozne: Roznica[]; stara: string; nowa: string }) {
  return (
    <ul className="roznice">
      {rozne.map((r, i) => (
        <li key={i}>
          <strong>{r.co}</strong>
          <dl>
            {r.pola.map((p) => (
              <div key={p.etykieta}>
                <dt>{p.etykieta}</dt>
                <dd>{stara}: {p.stare}</dd>
                <dd>{nowa}: {p.nowe}</dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}

function Konflikt({ rozne, wczytaj }: { rozne: Roznica[]; wczytaj: () => void }) {
  return (
    <div className="komunikat komunikat--blad konflikt" role="alert">
      <p>Ktoś inny zapisał ten szkic. Twoja zmiana nie jest zapisana.</p>
      {rozne.length === 0 ? (
        <p>Zapisana treść jest taka sama jak Twoja.</p>
      ) : (
        <OpisRoznic rozne={rozne} stara="Zapisane" nowa="Twoje" />
      )}
      <p>Skopiuj to, co chcesz zachować, a potem wczytaj zapisaną wersję.</p>
      <button type="button" className="przycisk przycisk--drugi" onClick={wczytaj}>Wczytaj zapisaną wersję</button>
    </div>
  );
}

export function EdytorSzkicu({ w, adres, zapis, zablokowany, przepisy, przeglad, wybrany, wybierz, wczytaj, zmieniony }: {
  w: WersjaListy;
  adres: string;
  zapis: Zapis;
  /** Trwa publikacja, testy albo oczekiwanie na odczyt, po których edytor znika albo wczytuje się od nowa. */
  zablokowany: boolean;
  przepisy: ReturnType<typeof usePrzepisy>;
  /** Punkty, które może zastąpić lista szczegółowa. */
  przeglad: Przeglad;
  /** Identyfikator punktu; zostaje po zapisie. */
  wybrany: string | undefined;
  wybierz: (id: string | undefined) => void;
  /** Odświeża stronę; po awarii oddaje `undefined`. */
  wczytaj: () => Promise<WersjaListy | undefined>;
  /** Czy są niezapisane zmiany. */
  zmieniony: (tak: boolean) => void;
}) {
  // Bez edytora (np. ktoś opublikował szkic) nie ma już czego chronić.
  useEffect(() => () => zmieniony(false), [zmieniony]);
  const [tresc, ustawTresc] = useState(w.tresc);
  const [powod, ustawPowod] = useState('');
  const [bledy, ustawBledy] = useState<BladPola[]>([]);
  const [komunikaty, ustawKomunikaty] = useState<Record<string, string | undefined>>({});
  const [zapisana, ustawZapisana] = useState<TrescListy>();
  const ogolna = w.lista.rodzaj === 'ogolna';
  const nr = Math.max(0, tresc.punkty.findIndex((p) => p.id === wybrany));
  const punkt = tresc.punkty[nr];
  const inne = zmienione(oczysc(tresc, ogolna), w.poprzednia?.tresc);
  const zmien = (t: TrescListy) => {
    ustawTresc(t);
    zmieniony(true);
  };

  const wyslij = () =>
    void zapis.zapisz(async () => {
      const czysta = oczysc(tresc, ogolna);
      const znalezione = bledySzkicu(czysta, ogolna);
      ustawBledy(znalezione);
      ustawKomunikaty(komunikatyRodzaju(czysta, znalezione));
      const pierwszy = znalezione[0];
      if (pierwszy) {
        // Numery fraz w błędach dotyczą listy bez pustych wierszy, więc formularz pokazuje tę samą.
        ustawTresc(czysta);
        const numer = /^punkty\[(\d+)\]/.exec(pierwszy.pole)?.[1];
        if (numer) wybierz(czysta.punkty[Number(numer)]!.id);
        throw new BladZadania(422, numer ? 'pole_punktu' : pierwszy.pole === 'punkty' ? 'lista_bez_punktow' : 'pole_listy');
      }
      const dane: SzkicDane = { rewizja: w.rewizja, powod, tresc: czysta };
      try {
        await zadanie('PUT', adres, dane);
      } catch (blad) {
        // Punkt zniknął z przeglądu po otwarciu strony: nowy odczyt pokaże, który.
        if (blad instanceof BladZadania && blad.kod === 'zastapiony_punkt') przeglad.odswiez();
        if (!(blad instanceof BladZadania && blad.kod === 'konflikt_wersji')) throw blad;
        ustawZapisana((await zadanie<WersjaListy>('GET', adres)).tresc);
        return undefined;
      }
      zmieniony(false);
      await wczytaj();
      return sukces('Szkic jest zapisany.');
    });

  return (
    <Formularz zapis={zapis} zablokowany={zablokowany} wyslij={wyslij} aria-label="Treść szkicu">
      <Komunikat zapis={zapis} kodyPol={['powod_zmiany', 'pole_punktu', 'pole_listy', 'zastapiony_punkt']} />
      {zapisana && (
        <Konflikt
          rozne={roznice(zapisana, oczysc(tresc, ogolna), { przepis: przepisy.opis, punktOgolny: przeglad.nazwa })}
          // Dopiero po udanym odczycie, bo do tego czasu własna treść jest tylko tutaj.
          wczytaj={() => void wczytaj().then((nowa) => nowa && zmieniony(false))}
        />
      )}
      <div className="siatka">
        <Pole
          etykieta="Nazwa w Wordzie"
          maxLength={120}
          value={tresc.nazwa}
          onChange={(e) => zmien({ ...tresc, nazwa: e.target.value })}
          blad={bledy.some((b) => b.pole === 'nazwa') ? 'Wpisz nazwę listy.' : undefined}
        />
        <Pole
          etykieta="Stan prawny na dzień"
          type="date"
          value={tresc.stan_prawny}
          onChange={(e) => zmien({ ...tresc, stan_prawny: e.target.value })}
          blad={bledy.some((b) => b.pole === 'stan_prawny') ? 'Wybierz dzień.' : undefined}
        />
      </div>
      <div className="edytor">
        <div>
          <ol className="punkty" aria-label="Punkty listy">
            {tresc.punkty.map((p, i) => (
              <li key={p.id}>
                <button type="button" aria-current={i === nr} data-zmieniony={inne.has(p.id)} onClick={() => wybierz(p.id)}>
                  {i + 1}. {p.nazwa || 'Nowy punkt'}
                  {inne.has(p.id) && ', zmieniony'}
                </button>
              </li>
            ))}
          </ol>
          <button
            type="button"
            className="przycisk przycisk--drugi"
            onClick={() => {
              const id = `punkt-${crypto.randomUUID().slice(0, 8)}`;
              zmien({
                ...tresc,
                punkty: [
                  ...tresc.punkty,
                  { id, nazwa: '', pytanie: '', podstawa: '', waga: '' as Waga, frazy: [], warunek: '', przepisy: [] },
                ],
              });
              ustawBledy([]);
              wybierz(id);
            }}
          >
            Dodaj punkt
          </button>
        </div>
        {punkt ? (
          <FormularzPunktu
            key={punkt.id}
            punkt={punkt}
            ogolna={ogolna}
            zmien={(p) => zmien({ ...tresc, punkty: tresc.punkty.map((x) => (x.id === p.id ? p : x)) })}
            usun={() => {
              ustawBledy([]);
              zmien({ ...tresc, punkty: tresc.punkty.filter((x) => x.id !== punkt.id) });
            }}
            bledy={bledy
              .filter((b) => b.pole.startsWith(`punkty[${nr}].`))
              .map((b) => ({ ...b, pole: b.pole.slice(`punkty[${nr}].`.length) }))}
            przepisy={przepisy}
          />
        ) : (
          <p>Ta wersja nie ma jeszcze punktów. Dodaj pierwszy.</p>
        )}
      </div>
      {ogolna ? (
        <PolaSygnalow tresc={tresc} zmien={zmien} komunikaty={komunikaty} />
      ) : (
        <PolaRozpoznania
          tresc={tresc}
          zmien={zmien}
          komunikaty={komunikaty}
          przeglad={przeglad}
          bladZastapionych={bladPola(zapis, 'zastapiony_punkt')}
        />
      )}
      <PoleTekstowe
        etykieta="Powód zmiany"
        rows={2}
        maxLength={500}
        value={powod}
        onChange={(e) => {
          ustawPowod(e.target.value);
          zmieniony(true);
        }}
        blad={bladPola(zapis, 'powod_zmiany')}
      />
      <Zapisz trwa={zapis.trwa}>Zapisz szkic</Zapisz>
    </Formularz>
  );
}
