import { RODZAJE_LISTY, type ListaKontrolna, type NowySzkic, type RodzajListy } from '@redacta/kontrakt';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { zadanie } from '../api.ts';
import {
  BladOdswiezenia, bladPola, Formularz, Komunikat, Ladowanie, Pole, Tabela, useDane, useZapis, Wybor, Zapisz,
} from '../komponenty.tsx';
import { ANULUJ, BRAK_WERSJI, chwila, RODZAJE_LIST, STANY_WERSJI, W_KAZDYM_DOKUMENCIE } from '../komunikaty.ts';
import { useRola } from '../sesja.tsx';

export const adresWersji = (lista: string, numer: string) => `/listy/${lista}/wersje/${numer}`;

/** Np. „Opublikowana, od 01.02.2027, 00:00” dla wersji, która dopiero zacznie obowiązywać. */
export const opisStanu = ({ stan, obowiazuje_od }: Pick<ListaKontrolna['wersje'][number], 'stan' | 'obowiazuje_od'>) =>
  stan === 'opublikowana' && obowiazuje_od && new Date(obowiazuje_od) > new Date()
    ? `${STANY_WERSJI[stan]}, od ${chwila(obowiazuje_od)}`
    : STANY_WERSJI[stan];

export function Listy() {
  const { dane, blad, odswiez } = useDane<ListaKontrolna[]>('/api/redakcja/listy');
  const [nowa, ustawNowa] = useState(false);
  const [nazwa, ustawNazwe] = useState('');
  const [rodzaj, ustawRodzaj] = useState<RodzajListy>('szczegolowa');
  const dodanie = useZapis();
  const szkic = useZapis();
  const ekspert = useRola('ekspert');
  const idz = useNavigate();
  const otworz = async (nowy: Promise<NowySzkic>) => {
    const { lista, numer } = await nowy;
    await idz(adresWersji(lista, numer));
    return undefined;
  };
  const ogolna = dane?.find((l) => l.rodzaj === 'ogolna');
  return (
    <>
      <div className="naglowek">
        <h1>Listy kontrolne</h1>
        {ekspert && !nowa && <button type="button" className="przycisk" onClick={() => ustawNowa(true)}>Dodaj listę</button>}
      </div>
      {ekspert && nowa && (
        <Formularz
          zapis={dodanie}
          zablokowany={szkic.trwa}
          className="waski"
          aria-labelledby="nowa-lista"
          wyslij={() => void dodanie.zapisz(() => otworz(zadanie<NowySzkic>('POST', '/api/redakcja/listy', { nazwa, rodzaj })))}
        >
          <h2 id="nowa-lista">Nowa lista</h2>
          <Komunikat zapis={dodanie} kodyPol={['nazwa_listy', 'lista_istnieje', 'przeglad_istnieje']} />
          <Pole
            etykieta="Nazwa listy"
            autoFocus
            maxLength={120}
            value={nazwa}
            onChange={(e) => ustawNazwe(e.target.value)}
            blad={bladPola(dodanie, 'nazwa_listy', 'lista_istnieje')}
          />
          <Wybor
            etykieta="Rodzaj listy"
            podpowiedz="Po dodaniu listy nie można zmienić jej rodzaju."
            value={rodzaj}
            onChange={(e) => ustawRodzaj(e.target.value as RodzajListy)}
            blad={bladPola(dodanie, 'przeglad_istnieje')}
          >
            {RODZAJE_LISTY.map((r) => <option key={r} value={r}>{RODZAJE_LIST[r]}</option>)}
          </Wybor>
          <div className="przyciski">
            <Zapisz trwa={dodanie.trwa}>Dodaj listę</Zapisz>
            <button
              type="button"
              className="przycisk przycisk--drugi"
              onClick={() => {
                ustawNowa(false);
                dodanie.ustawWynik(undefined);
              }}
            >
              {ANULUJ}
            </button>
          </div>
        </Formularz>
      )}
      <Komunikat zapis={szkic} odswiez={() => void odswiez().then(() => szkic.ustawWynik(undefined))} />
      {dane && <BladOdswiezenia blad={blad} ponow={() => void odswiez()} />}
      {!dane ? (
        <Ladowanie blad={blad} ponow={() => void odswiez()} />
      ) : dane.length === 0 ? (
        <p>Nie ma jeszcze list. Dodaj pierwszą.</p>
      ) : (
        <Tabela opis="Listy kontrolne" naglowki={['Lista', 'Wersja u klientów', 'Wersje', ...(ekspert ? ['Szkic'] : [])]}>
          {dane.map((l) => {
            const otwarty = l.wersje.find((w) => w.stan === 'szkic');
            return (
              <tr key={l.id}>
                <th scope="row">
                  {l.nazwa}
                  {l.rodzaj === 'ogolna' && <>{' '}<span className="adres">{W_KAZDYM_DOKUMENCIE}</span></>}
                </th>
                <td>
                  {l.obowiazujaca
                    ? `Wersja ${l.obowiazujaca}`
                    : l.wersje.some((w) => w.stan === 'wycofana') ? BRAK_WERSJI : 'Jeszcze nieopublikowana'}
                </td>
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
                    {otwarty ? (
                      <Link className="link" to={adresWersji(l.id, otwarty.numer)} aria-label={`Otwórz szkic: ${l.nazwa}`}>
                        Otwórz szkic
                      </Link>
                    ) : (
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
            );
          })}
        </Tabela>
      )}
      {ogolna && (
        <p className="adres">
          {ogolna.nazwa} działa w każdym dokumencie. Listę szczegółową Redacta dokłada, gdy rozpozna rodzaj dokumentu. Klienci
          pracują na opublikowanej wersji, dopóki nie zatwierdzisz nowej.
        </p>
      )}
    </>
  );
}
