import type { OrganizacjaSzczegoly } from '@redacta/kontrakt';
import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { zadanie } from '../api.ts';
import {
  bladPola, Formularz, Komunikat, Ladowanie, Okno, PoleTekstowe, Stan, sukces, useDane, useZapis, uwaga, Zapisz,
} from '../komponenty.tsx';
import { SZKIC, ZAPISANO } from '../komunikaty.ts';
import { FormularzOrganizacji } from './FormularzOrganizacji.tsx';
import { Licencja } from './Licencja.tsx';
import { Osoby } from './Osoby.tsx';

function Blokada({ o, odswiez }: { o: OrganizacjaSzczegoly; odswiez: () => Promise<void> }) {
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
    <section aria-labelledby="blokada">
      <h2 id="blokada">Blokada</h2>
      {!okno && <Komunikat zapis={zapis} odswiez={() => void odswiez().then(() => zapis.ustawWynik(undefined))} />}
      {o.blokada ? (
        <>
          <p>Organizacja jest zablokowana. Powód widoczny tylko dla ISKT: {o.blokada.powod}</p>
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
        </>
      ) : (
        <>
          <p>Blokada od razu odbiera dostęp wszystkim osobom organizacji.</p>
          <button type="button" className="przycisk przycisk--drugi" onClick={() => ustawOkno(true)}>
            Zablokuj
          </button>
        </>
      )}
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
    </section>
  );
}

function Szczegoly({ o, odswiez }: { o: OrganizacjaSzczegoly; odswiez: () => Promise<void> }) {
  const zapisOrganizacji = useZapis();
  const zapisLicencji = useZapis();
  // Numer rośnie po „Odśwież” przy konflikcie, więc formularz bierze nowe dane, nawet gdy wersja się nie zmieniła.
  const [proba, ustawProbe] = useState(0);
  const { ustawWynik } = zapisLicencji;
  const { state } = useLocation() as { state: { nowa?: boolean } | null };
  // Tylko przy wejściu: stan nawigacji zostaje w historii także po uzupełnieniu licencji.
  const [nowySzkic] = useState(state?.nowa === true && o.licencja.rodzaj === 'szkic');
  useEffect(() => {
    if (nowySzkic) ustawWynik(uwaga(SZKIC));
  }, [nowySzkic, ustawWynik]);

  const poKonflikcie = (zapis: typeof zapisLicencji) => () =>
    void odswiez().then(() => {
      zapis.ustawWynik(undefined);
      ustawProbe((n) => n + 1);
    });

  return (
    <>
      <div className="naglowek">
        <h1>{o.nazwa}</h1>
        <Stan stan={o.licencja.stan} />
      </div>
      <p><Link to={`/dziennik?organizacja=${o.id}`}>Dziennik zmian tej organizacji</Link></p>
      <Licencja
        key={`licencja-${o.licencja.wersja}-${proba}`}
        o={o}
        zapis={zapisLicencji}
        odswiez={odswiez}
        poKonflikcie={poKonflikcie(zapisLicencji)}
      />
      <Osoby o={o} odswiez={odswiez} />
      <section aria-labelledby="organizacja">
        <h2 id="organizacja">Organizacja i jednostki</h2>
        <FormularzOrganizacji
          key={`organizacja-${o.wersja}-${proba}`}
          poczatek={o}
          zapis={zapisOrganizacji}
          odswiez={poKonflikcie(zapisOrganizacji)}
          zapisz={(dane) =>
            void zapisOrganizacji.zapisz(async () => {
              await zadanie('PUT', `/api/admin/organizacje/${o.id}`, { ...dane, wersja: o.wersja });
              await odswiez();
              return sukces(ZAPISANO);
            })
          }
        />
      </section>
      <Blokada o={o} odswiez={odswiez} />
    </>
  );
}

export function Klient() {
  const { id } = useParams();
  const { dane, blad, odswiez } = useDane<OrganizacjaSzczegoly>(`/api/admin/organizacje/${id}`);
  return (
    <>
      <p><Link to="/klienci">Klienci i licencje</Link></p>
      {dane ? (
        <Szczegoly key={dane.id} o={dane} odswiez={odswiez} />
      ) : (
        <>
          <h1>Klient</h1>
          <Ladowanie blad={blad} ponow={() => void odswiez()} />
        </>
      )}
    </>
  );
}
