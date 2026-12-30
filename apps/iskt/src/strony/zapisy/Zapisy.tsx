import { SCIEZKA_LISTY_ZAPISOW, SCIEZKA_PLIKU_ZAPISOW, sciezkaZapisu, type ZapisNaStart } from '@redacta/kontrakt';
import { useState } from 'react';
import { BladZadania, pobierzPlik, zadanie } from '../../api.ts';
import {
  BladOdswiezenia, Formularz, Komunikat, Ladowanie, Okno, Pole, sukces, Tabela, useDane, useZapis, uwaga, Wybor, Zapisz,
  type Wynik,
} from '../../komponenty.tsx';
import { ANULUJ, chwila, MIEJSCA, STRONY_ZAPISU, takNie, ZAPISY } from '../../komunikaty.ts';
import { useFiltr } from '../useFiltr.ts';
import { filtrDoAdresu, filtruj, filtrZAdresu, type Filtr } from './filtr.ts';

function Usuniecie({ osoba, zamknij, gotowe }: {
  osoba: ZapisNaStart;
  zamknij: () => void;
  gotowe: (wynik: Wynik) => Promise<void>;
}) {
  const zapis = useZapis(ZAPISY.nieUsuniety);
  const zamknijOkno = () => {
    if (!zapis.trwa) zamknij();
  };
  const usun = () =>
    void zapis.zapisz(async () => {
      try {
        await zadanie('DELETE', sciezkaZapisu(osoba.id));
      } catch (blad) {
        // Osoba mogła się w tym czasie wypisać.
        if (!(blad instanceof BladZadania) || blad.status !== 404) throw blad;
        await gotowe(uwaga(ZAPISY.juzUsuniety));
        return undefined;
      }
      await gotowe(sukces(ZAPISY.usuniety));
      return undefined;
    });
  return (
    <Okno tytul={ZAPISY.usunac} zamknij={zamknijOkno}>
      <Formularz zapis={zapis} wyslij={usun}>
        <Komunikat zapis={zapis} />
        <p><strong className="adres">{osoba.email}</strong></p>
        <p>{ZAPISY.poUsunieciu}</p>
        <div className="przyciski">
          <Zapisz trwa={zapis.trwa} wToku={ZAPISY.usuwamy}>{ZAPISY.usun}</Zapisz>
          <button type="button" className="przycisk przycisk--drugi" onClick={zamknijOkno}>{ANULUJ}</button>
        </div>
      </Formularz>
    </Okno>
  );
}

function Lista({ zapisy, usun }: { zapisy: ZapisNaStart[]; usun: (osoba: ZapisNaStart) => void }) {
  const { filtr, zmien } = useFiltr(filtrZAdresu, filtrDoAdresu);
  const pasujace = filtruj(zapisy, filtr);
  return (
    <>
      <div className="filtry" role="search">
        <Pole etykieta={ZAPISY.szukaj} type="search" value={filtr.szukaj} onChange={(e) => zmien({ szukaj: e.target.value })} />
        <Wybor
          etykieta={ZAPISY.miejsce} value={filtr.miejsce}
          onChange={(e) => zmien({ miejsce: e.target.value as Filtr['miejsce'] })}
        >
          <option value="">{ZAPISY.wszystkie}</option>
          {Object.entries(MIEJSCA).map(([miejsce, nazwa]) => <option key={miejsce} value={miejsce}>{nazwa}</option>)}
        </Wybor>
        <Wybor
          etykieta={ZAPISY.prezentacja} value={filtr.prezentacja}
          onChange={(e) => zmien({ prezentacja: e.target.value as Filtr['prezentacja'] })}
        >
          <option value="">{ZAPISY.wszystkie}</option>
          <option value="tak">{ZAPISY.chce}</option>
        </Wybor>
      </div>
      {pasujace.length === 0 ? (
        <p role="status">{ZAPISY.brakPasujacych}</p>
      ) : (
        <Tabela opis={ZAPISY.tytul} naglowki={ZAPISY.kolumny}>
          {pasujace.map((z) => (
            <tr key={z.id}>
              <th scope="row">
                {z.email}
                {z.organizacja && <span className="adres">{z.organizacja}</span>}
              </th>
              <td>{MIEJSCA[z.miejsce]}</td>
              <td>{takNie(z.prezentacja)}</td>
              <td>{STRONY_ZAPISU[z.strona] ?? z.strona}</td>
              <td>{chwila(z.potwierdzono)}</td>
              <td>
                <button type="button" className="link" aria-label={`${ZAPISY.usun}: ${z.email}`} onClick={() => usun(z)}>
                  {ZAPISY.usun}
                </button>
              </td>
            </tr>
          ))}
        </Tabela>
      )}
    </>
  );
}

/** Zapisy na start (W-24): lista potwierdzonych, pobranie do pliku i usunięcie. */
export function Zapisy() {
  const { dane, blad, odswiez } = useDane<ZapisNaStart[]>(SCIEZKA_LISTY_ZAPISOW);
  const zapis = useZapis(ZAPISY.niePobrana);
  const [doUsuniecia, ustawDoUsuniecia] = useState<ZapisNaStart>();
  const zamknij = () => ustawDoUsuniecia(undefined);
  const pobierz = () =>
    void zapis.zapisz(async () => {
      await pobierzPlik(SCIEZKA_PLIKU_ZAPISOW, 'zapisy-na-start.csv');
      return sukces(ZAPISY.pobrana);
    });
  return (
    <>
      <div className="naglowek">
        <h1>{ZAPISY.tytul}</h1>
        {dane && dane.length > 0 && (
          <button type="button" className="przycisk" aria-disabled={zapis.trwa || undefined} onClick={pobierz}>
            {zapis.trwa ? ZAPISY.pobieramy : ZAPISY.pobierz}
          </button>
        )}
      </div>
      <p>{ZAPISY.opis}</p>
      <Komunikat zapis={zapis} />
      {!dane ? (
        <Ladowanie blad={blad} ponow={() => void odswiez()} />
      ) : (
        <>
          <BladOdswiezenia blad={blad} ponow={() => void odswiez()} />
          {dane.length === 0 ? (
            <p>{ZAPISY.pusta}</p>
          ) : (
            <Lista
              zapisy={dane}
              usun={(osoba) => {
                zapis.ustawWynik(undefined);
                ustawDoUsuniecia(osoba);
              }}
            />
          )}
        </>
      )}
      {doUsuniecia && (
        <Usuniecie
          osoba={doUsuniecia}
          zamknij={zamknij}
          gotowe={async (wynik) => {
            await odswiez();
            zamknij();
            zapis.ustawWynik(wynik);
          }}
        />
      )}
    </>
  );
}
