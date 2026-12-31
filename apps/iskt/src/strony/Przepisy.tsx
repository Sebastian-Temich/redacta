import type { PrzepisDane, Regulacja, RegulacjaDane } from '@redacta/kontrakt';
import { useState } from 'react';
import { zadanie } from '../api.ts';
import {
  BladOdswiezenia, bladPola, Formularz, Komunikat, Ladowanie, Okno, Pole, PoleTekstowe, sukces, Tabela, useDane, useZapis,
  Zapisz, type Wynik,
} from '../komponenty.tsx';
import { data, ZAPISANO } from '../komunikaty.ts';
import { useRola } from '../sesja.tsx';

type Przepis = Regulacja['przepisy'][number];

interface WlasciwosciOkna {
  odswiez: () => Promise<void>;
  zamknij: () => void;
  gotowe: (w: Wynik) => void;
}

function OknoRegulacji({ regulacja, odswiez, zamknij, gotowe }: { regulacja?: Regulacja | undefined } & WlasciwosciOkna) {
  const [dane, ustaw] = useState<RegulacjaDane>({
    nazwa: regulacja?.nazwa ?? '', numer: regulacja?.numer ?? '', zrodlo: regulacja?.zrodlo ?? '',
  });
  // Jeden na otwarcie formularza, więc ponowienie po utracie odpowiedzi nie doda drugiej regulacji.
  const [operacja] = useState(() => crypto.randomUUID());
  const zapis = useZapis();
  return (
    <Okno tytul={regulacja ? `Zmień regulację: ${regulacja.nazwa}` : 'Dodaj regulację'} zamknij={() => !zapis.trwa && zamknij()}>
      <Formularz
        zapis={zapis}
        wyslij={() =>
          void zapis.zapisz(async () => {
            if (regulacja) await zadanie('PUT', `/api/redakcja/regulacje/${regulacja.id}`, { ...dane, wersja: regulacja.wersja });
            else await zadanie('POST', '/api/redakcja/regulacje', { ...dane, operacja });
            await odswiez();
            gotowe(sukces(ZAPISANO));
            return undefined;
          })
        }
      >
        <Komunikat zapis={zapis} odswiez={() => void odswiez().then(zamknij)} />
        <Pole etykieta="Nazwa regulacji" maxLength={200} value={dane.nazwa} onChange={(e) => ustaw({ ...dane, nazwa: e.target.value })} />
        <Pole
          etykieta="Numer"
          maxLength={100}
          podpowiedz="Np. 2016/679 albo Dz.U. 2026 poz. 1."
          value={dane.numer}
          onChange={(e) => ustaw({ ...dane, numer: e.target.value })}
        />
        <Pole
          etykieta="Link do źródła"
          type="url"
          maxLength={500}
          podpowiedz="Adres zaczyna się od https://."
          value={dane.zrodlo}
          onChange={(e) => ustaw({ ...dane, zrodlo: e.target.value })}
        />
        <div className="przyciski">
          <Zapisz trwa={zapis.trwa}>Zapisz regulację</Zapisz>
          <button type="button" className="przycisk przycisk--drugi" onClick={zamknij} disabled={zapis.trwa}>Anuluj</button>
        </div>
      </Formularz>
    </Okno>
  );
}

function OknoPrzepisu({ regulacja, przepis, odswiez, zamknij, gotowe }: {
  regulacja: Regulacja;
  przepis?: Przepis | undefined;
} & WlasciwosciOkna) {
  const [dane, ustaw] = useState<PrzepisDane>({
    oznaczenie: przepis?.oznaczenie ?? '', tresc: przepis?.tresc ?? '', od: przepis?.od ?? '', do: przepis?.do ?? null,
  });
  const zapis = useZapis();
  return (
    <Okno tytul={przepis ? `Zmień przepis: ${przepis.oznaczenie}` : `Dodaj przepis: ${regulacja.nazwa}`} zamknij={() => !zapis.trwa && zamknij()}>
      <Formularz
        zapis={zapis}
        wyslij={() =>
          void zapis.zapisz(async () => {
            if (przepis) await zadanie('PUT', `/api/redakcja/przepisy/${przepis.id}`, { ...dane, wersja: przepis.wersja });
            else await zadanie('POST', `/api/redakcja/regulacje/${regulacja.id}/przepisy`, dane);
            await odswiez();
            gotowe(sukces(ZAPISANO));
            return undefined;
          })
        }
      >
        <Komunikat zapis={zapis} kodyPol={['daty', 'daty_nachodza']} odswiez={() => void odswiez().then(zamknij)} />
        <Pole
          etykieta="Oznaczenie"
          maxLength={200}
          podpowiedz="Np. art. 28 ust. 3 lit. a."
          value={dane.oznaczenie}
          onChange={(e) => ustaw({ ...dane, oznaczenie: e.target.value })}
        />
        <PoleTekstowe
          etykieta="Tekst przepisu"
          rows={6}
          maxLength={20000}
          value={dane.tresc}
          onChange={(e) => ustaw({ ...dane, tresc: e.target.value })}
        />
        <div className="siatka">
          <Pole
            etykieta="Obowiązuje od"
            type="date"
            value={dane.od}
            onChange={(e) => ustaw({ ...dane, od: e.target.value })}
            blad={bladPola(zapis, 'daty_nachodza')}
          />
          <Pole
            etykieta="Obowiązuje do"
            type="date"
            podpowiedz="Puste pole: bez daty końca."
            value={dane.do ?? ''}
            onChange={(e) => ustaw({ ...dane, do: e.target.value || null })}
            blad={bladPola(zapis, 'daty')}
          />
        </div>
        <div className="przyciski">
          <Zapisz trwa={zapis.trwa}>Zapisz przepis</Zapisz>
          <button type="button" className="przycisk przycisk--drugi" onClick={zamknij} disabled={zapis.trwa}>Anuluj</button>
        </div>
      </Formularz>
    </Okno>
  );
}

type Otwarte = { regulacja?: Regulacja; przepis?: Przepis; okno: 'regulacja' | 'przepis' };

export function Przepisy() {
  const { dane, blad, swieze, odswiez } = useDane<Regulacja[]>('/api/redakcja/regulacje');
  const [otwarte, ustawOtwarte] = useState<Otwarte>();
  const zapis = useZapis();
  const ekspert = useRola('ekspert');
  const okno: WlasciwosciOkna = {
    odswiez,
    zamknij: () => ustawOtwarte(undefined),
    gotowe: (w) => {
      ustawOtwarte(undefined);
      zapis.ustawWynik(w);
    },
  };
  return (
    <>
      <div className="naglowek">
        <h1>Przepisy</h1>
        {ekspert && (
          <button type="button" className="przycisk" onClick={() => ustawOtwarte({ okno: 'regulacja' })}>Dodaj regulację</button>
        )}
      </div>
      <Komunikat zapis={zapis} />
      {!dane && <Ladowanie blad={blad} ponow={() => void odswiez()} />}
      {dane && <BladOdswiezenia blad={blad} ponow={() => void odswiez()} />}
      {dane?.length === 0 && <p>Nie ma jeszcze przepisów. Dodaj pierwszą regulację.</p>}
      {dane?.map((r) => (
        <section key={r.id} aria-labelledby={`r-${r.id}`}>
          <h2 id={`r-${r.id}`}>{r.nazwa}</h2>
          <p>
            {r.numer}, <a href={r.zrodlo} target="_blank" rel="noreferrer">źródło</a>
          </p>
          {r.przepisy.length === 0 ? (
            <p>Ta regulacja nie ma jeszcze przepisów.</p>
          ) : (
            <Tabela opis={`Przepisy: ${r.nazwa}`} naglowki={['Oznaczenie', 'Tekst', 'Od', 'Do', ...(ekspert ? ['Zmiana'] : [])]}>
              {r.przepisy.map((p) => (
                <tr key={p.id}>
                  <th scope="row">{p.oznaczenie}</th>
                  <td>{p.tresc.length > 200 ? `${p.tresc.slice(0, 200)}…` : p.tresc}</td>
                  <td>{data(p.od)}</td>
                  <td>{p.do ? data(p.do) : 'bez końca'}</td>
                  {ekspert && (
                    <td>
                      <button
                        type="button"
                        className="link"
                        aria-label={`Zmień: ${p.oznaczenie}, od ${data(p.od)}`}
                        disabled={!swieze}
                        onClick={() => ustawOtwarte({ okno: 'przepis', regulacja: r, przepis: p })}
                      >
                        Zmień
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </Tabela>
          )}
          {ekspert && (
            <div className="przyciski">
              <button
                type="button"
                className="przycisk przycisk--drugi"
                aria-label={`Dodaj przepis: ${r.nazwa}`}
                onClick={() => ustawOtwarte({ okno: 'przepis', regulacja: r })}
              >
                Dodaj przepis
              </button>
              <button
                type="button"
                className="przycisk przycisk--drugi"
                aria-label={`Zmień regulację: ${r.nazwa}`}
                disabled={!swieze}
                onClick={() => ustawOtwarte({ okno: 'regulacja', regulacja: r })}
              >
                Zmień regulację
              </button>
            </div>
          )}
        </section>
      ))}
      {otwarte?.okno === 'regulacja' && <OknoRegulacji regulacja={otwarte.regulacja} {...okno} />}
      {otwarte?.okno === 'przepis' && <OknoPrzepisu regulacja={otwarte.regulacja!} przepis={otwarte.przepis} {...okno} />}
    </>
  );
}
