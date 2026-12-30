import type { OrganizacjaNaLiscie } from '@redacta/kontrakt';
import { useState } from 'react';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router';
import { Ladowanie, Pole, Stan, Tabela, useDane, Wybor } from '../komponenty.tsx';
import { data, KLIENCI, liczba, postepDemo, STANY_LICENCJI, TYPY_KLIENTOW } from '../komunikaty.ts';
import { filtrDoAdresu, filtruj, filtrZAdresu, koniecLicencji, type Filtr } from './filtr.ts';

/**
 * Filtr zapisany w adresie. Pole trzyma własną kopię, bo router zmienia adres z opóźnieniem i szybko wpisywany tekst
 * by się cofał. Kopia wraca do adresu, gdy zmienił go ktoś inny, np. „Klienci” w menu.
 */
function useFiltr() {
  const [parametry, ustawParametry] = useSearchParams();
  const { key, state } = useLocation() as { key: string; state: { filtr?: boolean } | null };
  const nawigacja = useNavigationType();
  const [filtr, ustaw] = useState(() => filtrZAdresu(parametry));
  const [wpis, ustawWpis] = useState(key);
  if (wpis !== key) {
    ustawWpis(key);
    // „Wstecz” też trafia na wpisy z tym znacznikiem, ale wtedy filtr ma wrócić z adresu.
    if (nawigacja === 'POP' || !state?.filtr) ustaw(filtrZAdresu(parametry));
  }
  const zmien = (zmiana: Partial<Filtr>) => {
    const nowy = { ...filtr, ...zmiana };
    ustaw(nowy);
    ustawParametry(filtrDoAdresu(nowy), { replace: true, state: { filtr: true }, preventScrollReset: true });
  };
  return { filtr, zmien };
}

/** Działająca licencja osoby indywidualnej to „Demo”; blokada i inne stany nazywają się jak u organizacji. */
export function StanKlienta({ typ, stan }: Pick<OrganizacjaNaLiscie, 'typ' | 'stan'>) {
  return typ === 'osoba' && stan === 'probna' ? <span className="stan stan--probna">{KLIENCI.demo}</span> : <Stan stan={stan} />;
}

function StanNaLiscie({ o }: { o: OrganizacjaNaLiscie }) {
  const koniec = koniecLicencji(o);
  return (
    <>
      {!(koniec && o.stan === 'aktywna') && <StanKlienta typ={o.typ} stan={o.stan} />}
      {koniec && <span className="stan stan--konczy_sie">{koniec}</span>}
    </>
  );
}

function ListaKlientow({ klienci }: { klienci: OrganizacjaNaLiscie[] }) {
  const { filtr, zmien } = useFiltr();
  const pasujacy = filtruj(klienci, filtr);
  return (
    <>
      <div className="filtry" role="search">
        <Pole etykieta={KLIENCI.szukaj} type="search" value={filtr.nazwa} onChange={(e) => zmien({ nazwa: e.target.value })} />
        <Wybor etykieta={KLIENCI.typ} value={filtr.typ} onChange={(e) => zmien({ typ: e.target.value as Filtr['typ'] })}>
          <option value="">{KLIENCI.wszystkie}</option>
          {Object.entries(TYPY_KLIENTOW).map(([typ, nazwa]) => <option key={typ} value={typ}>{nazwa}</option>)}
        </Wybor>
        <Wybor etykieta={KLIENCI.stan} value={filtr.stan} onChange={(e) => zmien({ stan: e.target.value as Filtr['stan'] })}>
          <option value="">{KLIENCI.wszystkie}</option>
          {Object.entries(STANY_LICENCJI).map(([stan, nazwa]) => <option key={stan} value={stan}>{nazwa}</option>)}
        </Wybor>
      </div>
      {pasujacy.length === 0 ? (
        <p role="status">{KLIENCI.brakPasujacych}</p>
      ) : (
        <Tabela opis="Klienci" naglowki={KLIENCI.kolumny}>
          {pasujacy.map((o) => (
            <tr key={o.id}>
              <th scope="row"><Link to={`/klienci/${o.id}`}>{o.nazwa}</Link></th>
              <td>{TYPY_KLIENTOW[o.typ]}</td>
              <td>
                {o.typ !== 'osoba' && `${liczba(o.jednostki, 'jednostka', 'jednostki', 'jednostek')}, `}
                {liczba(o.stanowiska, 'stanowisko', 'stanowiska', 'stanowisk')}
              </td>
              <td>{o.demo ? postepDemo(o.demo) : data(o.wazna_do)}</td>
              <td><StanNaLiscie o={o} /></td>
              <td>{o.osoby}</td>
            </tr>
          ))}
        </Tabela>
      )}
    </>
  );
}

export function Klienci() {
  const { dane, blad, odswiez } = useDane<OrganizacjaNaLiscie[]>('/api/admin/organizacje');
  return (
    <>
      <div className="naglowek">
        <h1>Klienci i licencje</h1>
        <Link className="przycisk" to="/klienci/nowa">Dodaj organizację</Link>
      </div>
      {!dane ? (
        <Ladowanie blad={blad} ponow={() => void odswiez()} />
      ) : dane.length === 0 ? (
        <p>{KLIENCI.brak}</p>
      ) : (
        <ListaKlientow klienci={dane} />
      )}
    </>
  );
}
