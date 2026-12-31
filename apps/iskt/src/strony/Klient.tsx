import type { NazwaListy, OrganizacjaSzczegoly } from '@redacta/kontrakt';
import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { zadanie } from '../api.ts';
import {
  BladOdswiezenia, bladPola, Formularz, Komunikat, Ladowanie, Okno, PoleTekstowe, sukces, useDane, useZapis, uwaga, Zapisz,
  type Dane,
} from '../komponenty.tsx';
import {
  liczba, OSOBA_INDYWIDUALNA, postepDemo, SZKIC, TYPY_KLIENTOW, WSZYSCY_KLIENCI, ZAPISANO,
} from '../komunikaty.ts';
import { FormularzOrganizacji } from './FormularzOrganizacji.tsx';
import { StanKlienta } from './Klienci.tsx';
import { Licencja } from './Licencja.tsx';
import { Osoby } from './Osoby.tsx';

/** Nazwa klienta, stan licencji i blokada dostępu. */
function Naglowek({ o, odswiez }: { o: OrganizacjaSzczegoly; odswiez: () => Promise<void> }) {
  const zapis = useZapis();
  const [okno, ustawOkno] = useState(false);
  const [powod, ustawPowod] = useState('');
  const adres = `/api/admin/organizacje/${o.id}/blokada`;
  const zamknij = () => {
    if (zapis.trwa) return;
    ustawOkno(false);
    zapis.ustawWynik(undefined);
  };
  return (
    <>
      <div className="naglowek">
        <h1>{o.nazwa}</h1>
        <div className="naglowek__akcje">
          <StanKlienta typ={o.typ} stan={o.licencja.stan} />
          {o.blokada ? (
            <button
              type="button"
              className="przycisk przycisk--drugi"
              disabled={zapis.trwa}
              onClick={() =>
                void zapis.zapisz(async () => {
                  await zadanie('DELETE', adres);
                  await odswiez();
                  return sukces(ZAPISANO);
                })
              }
            >
              {zapis.trwa ? 'Zapisujemy…' : 'Odblokuj'}
            </button>
          ) : (
            <button type="button" className="przycisk przycisk--drugi" onClick={() => ustawOkno(true)}>
              Zablokuj
            </button>
          )}
        </div>
      </div>
      {!okno && <Komunikat zapis={zapis} odswiez={() => void odswiez().then(() => zapis.ustawWynik(undefined))} />}
      {o.blokada && <p>Organizacja jest zablokowana. Powód widoczny tylko dla ISKT: {o.blokada.powod}</p>}
      {okno && (
        <Okno tytul={`Zablokować: ${o.nazwa}?`} zamknij={zamknij}>
          <Formularz
            zapis={zapis}
            wyslij={() =>
              void zapis.zapisz(async () => {
                await zadanie('POST', adres, { powod });
                await odswiez();
                ustawOkno(false);
                ustawPowod('');
                return sukces(ZAPISANO);
              })
            }
          >
            <Komunikat
              zapis={zapis}
              kodyPol={['powod']}
              odswiez={() => void odswiez().then(zamknij)}
            />
            <p>Blokada od razu odbiera dostęp wszystkim osobom organizacji.</p>
            <PoleTekstowe
              etykieta="Powód blokady"
              podpowiedz="Widoczny tylko dla ISKT."
              maxLength={500}
              value={powod}
              onChange={(e) => ustawPowod(e.target.value)}
              blad={bladPola(zapis, 'powod')}
            />
            <div className="przyciski">
              <Zapisz trwa={zapis.trwa}>Zablokuj</Zapisz>
              <button type="button" className="przycisk przycisk--drugi" onClick={zamknij}>Anuluj</button>
            </div>
          </Formularz>
        </Okno>
      )}
    </>
  );
}

interface Odczyt {
  o: OrganizacjaSzczegoly;
  blad: string | undefined;
  odswiez: () => Promise<void>;
  wczytaj: () => Promise<OrganizacjaSzczegoly | undefined>;
}

/**
 * Dane, z którymi zaczyna jeden formularz. Nowe bierze tylko po własnym zapisie albo „Odśwież”, a nie przy każdym
 * odczycie strony, więc czynność w innym miejscu nie kasuje wpisanej treści. Wersja jest z tego samego odczytu co
 * treść, więc cudza zmiana kończy się konfliktem, a nie nadpisaniem.
 */
function useDaneFormularza({ o, blad, wczytaj }: Odczyt) {
  const [stan, ustaw] = useState({ o, numer: 0, czeka: false });
  const przyjmij = (nowe: OrganizacjaSzczegoly) => ustaw((s) => ({ o: nowe, numer: s.numer + 1, czeka: false }));
  // Odczyt po zapisie się nie udał, a ponowiony już tak.
  if (stan.czeka && !blad) przyjmij(o);
  return {
    dane: stan.o,
    klucz: stan.numer,
    /** Formularz jest zapisany albo porzucony, ale nie ma jeszcze nowych danych. */
    czeka: stan.czeka,
    wczytaj: async () => {
      const nowe = await wczytaj();
      if (nowe) przyjmij(nowe);
      else ustaw((s) => ({ ...s, czeka: true }));
    },
  };
}

/** Licencja i dane organizacji. Montowane dopiero ze świeżymi danymi, bo z nich biorą treść i numer wersji. */
function Formularze({ nazwyList, ...odczyt }: Odczyt & { nazwyList: Dane<NazwaListy[]> }) {
  const { o } = odczyt;
  const zapisOrganizacji = useZapis();
  const zapisLicencji = useZapis();
  const organizacja = useDaneFormularza(odczyt);
  const licencja = useDaneFormularza(odczyt);
  const { ustawWynik } = zapisLicencji;
  const { state } = useLocation() as { state: { nowa?: boolean } | null };
  // Tylko przy wejściu: stan nawigacji zostaje w historii także po uzupełnieniu licencji.
  const [nowySzkic] = useState(state?.nowa === true && o.licencja.rodzaj === 'szkic');
  useEffect(() => {
    if (nowySzkic) ustawWynik(uwaga(SZKIC));
  }, [nowySzkic, ustawWynik]);

  const poKonflikcie = (zapis: typeof zapisLicencji, formularz: typeof licencja) => () =>
    void formularz.wczytaj().then(() => zapis.ustawWynik(undefined));

  return (
    <>
      <Licencja
        key={`licencja-${licencja.klucz}`}
        o={licencja.dane}
        nazwyList={nazwyList}
        zapis={zapisLicencji}
        zablokowany={licencja.czeka}
        odswiez={licencja.wczytaj}
        poKonflikcie={poKonflikcie(zapisLicencji, licencja)}
      />
      <section aria-labelledby="organizacja">
        <h2 id="organizacja">Organizacja i jednostki</h2>
        <FormularzOrganizacji
          key={`organizacja-${organizacja.klucz}`}
          poczatek={organizacja.dane}
          zapis={zapisOrganizacji}
          zablokowany={organizacja.czeka}
          odswiez={poKonflikcie(zapisOrganizacji, organizacja)}
          zapisz={(dane) =>
            void zapisOrganizacji.zapisz(async () => {
              await zadanie('PUT', `/api/admin/organizacje/${o.id}`, { ...dane, wersja: organizacja.dane.wersja });
              await organizacja.wczytaj();
              return sukces(ZAPISANO);
            })
          }
        />
      </section>
    </>
  );
}

function Szczegoly({ swieze, ...reszta }: Odczyt & { swieze: boolean; nazwyList: Dane<NazwaListy[]> }) {
  const { o, blad, odswiez } = reszta;
  return (
    <>
      <Naglowek o={o} odswiez={odswiez} />
      <p><Link to={`/dziennik?organizacja=${o.id}`}>Dziennik zmian tej organizacji</Link></p>
      {/* Kolejność jak przy czytaniu: osoby, licencja, dane organizacji. Na szerokim ekranie licencja stoi po prawej. */}
      <div className="kolumny klient">
        <Osoby o={o} swieze={swieze} odswiez={odswiez} />
        {swieze ? (
          <Formularze {...reszta} />
        ) : (
          // Nieudany odczyt pokazuje komunikat u góry strony.
          !blad && <section className="ramka"><Ladowanie blad={undefined} ponow={() => void odswiez()} /></section>
        )}
      </div>
    </>
  );
}

/** Bez dodawania osób i zmiany licencji: demo osoby prowadzi serwis (W-23 R8). */
function KlientIndywidualny({ o, odswiez }: Pick<Odczyt, 'o' | 'odswiez'>) {
  const stanowiska = o.jednostki.reduce((suma, j) => suma + j.stanowiska, 0);
  return (
    <>
      <Naglowek o={o} odswiez={odswiez} />
      <p><Link to={`/dziennik?organizacja=${o.id}`}>{OSOBA_INDYWIDUALNA.dziennik}</Link></p>
      <section aria-labelledby="dane-klienta">
        <h2 id="dane-klienta">{OSOBA_INDYWIDUALNA.dane}</h2>
        <dl className="dane">
          <div>
            <dt>{OSOBA_INDYWIDUALNA.email}</dt>
            <dd>{o.osoby.map((osoba) => osoba.email).join(', ')}</dd>
          </div>
          <div>
            <dt>{OSOBA_INDYWIDUALNA.typ}</dt>
            <dd>{TYPY_KLIENTOW[o.typ]}</dd>
          </div>
          <div>
            <dt>{OSOBA_INDYWIDUALNA.licencja}</dt>
            <dd>{liczba(stanowiska, 'stanowisko', 'stanowiska', 'stanowisk')}</dd>
          </div>
          {o.demo && (
            <div>
              <dt>{OSOBA_INDYWIDUALNA.demo}</dt>
              <dd>{postepDemo(o.demo)}</dd>
            </div>
          )}
        </dl>
      </section>
    </>
  );
}

export function Klient() {
  const { id } = useParams();
  const { dane, blad, swieze, odswiez, wczytaj } = useDane<OrganizacjaSzczegoly>(`/api/admin/organizacje/${id}`);
  // Razem z klientem, a nie po nim: licencja potrzebuje obu odpowiedzi.
  const nazwyList = useDane<NazwaListy[]>('/api/admin/listy');
  return (
    <>
      <p><Link to="/klienci">{WSZYSCY_KLIENCI}</Link></p>
      {dane ? (
        <>
          <BladOdswiezenia blad={blad} ponow={() => void odswiez()} />
          {dane.typ === 'osoba' ? (
            <KlientIndywidualny key={dane.id} o={dane} odswiez={odswiez} />
          ) : (
            <Szczegoly
              key={dane.id} o={dane} swieze={swieze} blad={blad} odswiez={odswiez} wczytaj={wczytaj} nazwyList={nazwyList}
            />
          )}
        </>
      ) : (
        <>
          <h1>Klient</h1>
          <Ladowanie blad={blad} ponow={() => void odswiez()} />
        </>
      )}
    </>
  );
}
