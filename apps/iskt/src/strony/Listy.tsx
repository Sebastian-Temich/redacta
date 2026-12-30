import type { ListaKontrolna, NowySzkic } from '@redacta/kontrakt';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { zadanie } from '../api.ts';
import {
  BladOdswiezenia, bladPola, Formularz, Komunikat, Ladowanie, Pole, Tabela, useDane, useZapis, Zapisz,
} from '../komponenty.tsx';
import { BRAK_WERSJI, chwila, STANY_WERSJI } from '../komunikaty.ts';
import { useRola } from '../sesja.tsx';

export const adresWersji = (lista: string, numer: string) => `/listy/${lista}/wersje/${numer}`;

/** Np. „Opublikowana, od 01.02.2027, 00:00” dla wersji, która dopiero zacznie obowiązywać. */
export const opisStanu = ({ stan, obowiazuje_od }: Pick<ListaKontrolna['wersje'][number], 'stan' | 'obowiazuje_od'>) =>
  stan === 'opublikowana' && obowiazuje_od && new Date(obowiazuje_od) > new Date()
    ? `${STANY_WERSJI[stan]}, od ${chwila(obowiazuje_od)}`
    : STANY_WERSJI[stan];

export function Listy() {
  const { dane, blad, odswiez } = useDane<ListaKontrolna[]>('/api/redakcja/listy');
  const [nazwa, ustawNazwe] = useState('');
  const dodanie = useZapis();
  const szkic = useZapis();
  const ekspert = useRola('ekspert');
  const idz = useNavigate();
  const otworz = async (nowy: Promise<NowySzkic>) => {
    const { lista, numer } = await nowy;
    await idz(adresWersji(lista, numer));
    return undefined;
  };
  return (
    <>
      <h1>Listy kontrolne</h1>
      <Komunikat zapis={szkic} odswiez={() => void odswiez().then(() => szkic.ustawWynik(undefined))} />
      {dane && <BladOdswiezenia blad={blad} ponow={() => void odswiez()} />}
      {!dane ? (
        <Ladowanie blad={blad} ponow={() => void odswiez()} />
      ) : dane.length === 0 ? (
        <p>Nie ma jeszcze list. Dodaj pierwszą.</p>
      ) : (
        <Tabela opis="Listy kontrolne" naglowki={['Lista', 'Obowiązuje', 'Wersje', ...(ekspert ? ['Szkic'] : [])]}>
          {dane.map((l) => (
            <tr key={l.id}>
              <th scope="row">{l.nazwa}</th>
              <td>{l.obowiazujaca ? `Wersja ${l.obowiazujaca}` : l.wersje.some((w) => w.stan === 'wycofana') ? BRAK_WERSJI : 'Jeszcze nic'}</td>
              <td>
                {l.wersje.length === 0 && 'Brak wersji'}
                <ul>
                  {l.wersje.map((w) => (
                    <li key={w.numer}>
                      <Link to={adresWersji(l.id, w.numer)} aria-label={`${l.nazwa}, wersja ${w.numer}`}>{w.numer}</Link>{' '}
                      {opisStanu(w)}
                    </li>
                  ))}
                </ul>
              </td>
              {ekspert && (
                <td>
                  {!l.wersje.some((w) => w.stan === 'szkic') && (
                    <button
                      type="button"
                      className="link"
                      aria-label={`Utwórz szkic: ${l.nazwa}`}
                      disabled={szkic.trwa || dodanie.trwa}
                      onClick={() => void szkic.zapisz(() => otworz(zadanie<NowySzkic>('POST', `/api/redakcja/listy/${l.id}/szkic`)))}
                    >
                      Utwórz szkic
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </Tabela>
      )}
      {ekspert && (
        <Formularz
          zapis={dodanie}
          zablokowany={szkic.trwa}
          className="waski"
          aria-labelledby="nowa-lista"
          wyslij={() => void dodanie.zapisz(() => otworz(zadanie<NowySzkic>('POST', '/api/redakcja/listy', { nazwa })))}
        >
          <h2 id="nowa-lista">Dodaj listę</h2>
          <Komunikat zapis={dodanie} kodyPol={['nazwa_listy', 'lista_istnieje']} />
          <Pole
            etykieta="Nazwa listy"
            maxLength={120}
            value={nazwa}
            onChange={(e) => ustawNazwe(e.target.value)}
            blad={bladPola(dodanie, 'nazwa_listy', 'lista_istnieje')}
          />
          <Zapisz trwa={dodanie.trwa}>Dodaj listę</Zapisz>
        </Formularz>
      )}
    </>
  );
}
