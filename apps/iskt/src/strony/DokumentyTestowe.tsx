import type {
  ListaKontrolna, StanPunktu, UmowaTestowaNaLiscie, UmowaTestowaSzczegoly, WersjaListy,
} from '@redacta/kontrakt';
import { useState } from 'react';
import { BladZadania, zadanie } from '../api.ts';
import {
  BladOdswiezenia, bladPola, Formularz, Komunikat, Ladowanie, Pole, PoleTekstowe, sukces, Tabela, useDane, useZapis, Wybor,
  Zapisz, Zaznaczenie, type Wynik, type Zapis,
} from '../komponenty.tsx';
import { STANY_PUNKTU, ZAPISANO } from '../komunikaty.ts';
import { useRola } from '../sesja.tsx';

interface WlasciwosciFormularza {
  zapis: Zapis;
  /** Trwa otwieranie innego dokumentu. */
  zablokowany: boolean;
  listy: ListaKontrolna[];
  zamknij: () => void;
  odswiez: () => Promise<void>;
  gotowe: (w: Wynik) => Promise<void>;
}

/** Punkty najnowszej wersji listy, bo na niej powstaje następny szkic i jego testy. */
function OczekiwaneWyniki({ wersja, oczekiwane, zmien, blad }: {
  wersja: ReturnType<typeof useDane<WersjaListy>>;
  oczekiwane: Record<string, StanPunktu>;
  zmien: (o: Record<string, StanPunktu>) => void;
  blad: string | undefined;
}) {
  if (!wersja.dane) return <Ladowanie blad={wersja.blad} ponow={() => void wersja.odswiez()} />;
  const { punkty } = wersja.dane.tresc;
  if (punkty.length === 0) return <p>Ta lista nie ma jeszcze punktów. Najpierw dodaj je w szkicu.</p>;
  return (
    <fieldset>
      <legend>Oczekiwane wyniki, wersja {wersja.dane.numer}</legend>
      <div className="siatka">
        {punkty.map((p) => (
          <Wybor
            key={p.id}
            etykieta={p.nazwa}
            value={oczekiwane[p.id] ?? ''}
            onChange={(e) => zmien({ ...oczekiwane, [p.id]: e.target.value as StanPunktu })}
            blad={blad && !oczekiwane[p.id] ? blad : undefined}
          >
            <option value="" disabled>Wybierz</option>
            {Object.entries(STANY_PUNKTU).map(([stan, nazwa]) => <option key={stan} value={stan}>{nazwa}</option>)}
          </Wybor>
        ))}
      </div>
    </fieldset>
  );
}

function FormularzUmowy({ umowa, zapis, zablokowany, listy, zamknij, odswiez, gotowe }: {
  umowa?: UmowaTestowaSzczegoly | undefined;
} & WlasciwosciFormularza) {
  const zWersja = listy.filter((l) => l.wersje.length > 0);
  const [lista, ustawListe] = useState(umowa?.lista ?? zWersja[0]?.id ?? '');
  const [nazwa, ustawNazwe] = useState(umowa?.nazwa ?? '');
  const [tekst, ustawTekst] = useState(umowa?.tekst ?? '');
  const [fikcyjna, ustawFikcyjna] = useState(umowa !== undefined);
  const [oczekiwane, ustawOczekiwane] = useState(umowa?.oczekiwane ?? {});
  // Jeden na otwarcie formularza, więc ponowienie po utracie odpowiedzi nie doda drugiego dokumentu.
  const [operacja] = useState(() => crypto.randomUUID());
  const najnowsza = zWersja.find((l) => l.id === lista)?.wersje[0]?.numer;
  const wersja = useDane<WersjaListy>(`/api/redakcja/listy/${lista}/wersje/${najnowsza}`);
  return (
    <section aria-labelledby="umowa">
      <h2 id="umowa">{umowa ? `Zmień dokument: ${umowa.nazwa}` : 'Nowy dokument testowy'}</h2>
      <Formularz
        zapis={zapis}
        zablokowany={zablokowany}
        aria-labelledby="umowa"
        wyslij={() =>
          void zapis.zapisz(async () => {
            const punkty = wersja.dane?.tresc.punkty ?? [];
            // Kolejność błędów jak w formularzu; braki w pozostałych polach zgłasza API.
            if (nazwa.trim() && tekst.trim() && (punkty.length === 0 || punkty.some((p) => !oczekiwane[p.id]))) {
              throw new BladZadania(422, 'oczekiwane');
            }
            const dane = {
              nazwa, tekst, fikcyjna,
              oczekiwane: Object.fromEntries(punkty.flatMap(({ id }) => (oczekiwane[id] ? [[id, oczekiwane[id]]] : []))),
            };
            if (umowa) await zadanie('PUT', `/api/redakcja/umowy-testowe/${umowa.id}`, { ...dane, rewizja: umowa.rewizja });
            else await zadanie('POST', '/api/redakcja/umowy-testowe', { ...dane, lista, operacja });
            await gotowe(sukces(ZAPISANO));
            return undefined;
          })
        }
      >
        <Komunikat zapis={zapis} kodyPol={['nazwa_umowy', 'tekst_umowy', 'fikcyjna']} odswiez={() => void odswiez().then(zamknij)} />
        <div className="siatka">
          <Wybor
            etykieta="Lista"
            value={lista}
            disabled={umowa !== undefined}
            onChange={(e) => {
              ustawListe(e.target.value);
              ustawOczekiwane({});
            }}
          >
            {zWersja.map((l) => <option key={l.id} value={l.id}>{l.nazwa}</option>)}
          </Wybor>
          <Pole
            etykieta="Nazwa dokumentu"
            maxLength={120}
            value={nazwa}
            onChange={(e) => ustawNazwe(e.target.value)}
            blad={bladPola(zapis, 'nazwa_umowy')}
          />
        </div>
        <PoleTekstowe
          etykieta="Tekst dokumentu"
          rows={12}
          podpowiedz="Każdy wiersz to osobny akapit. Wklejaj wyłącznie dokumenty fikcyjne."
          value={tekst}
          onChange={(e) => ustawTekst(e.target.value)}
          blad={bladPola(zapis, 'tekst_umowy')}
        />
        <OczekiwaneWyniki
          wersja={wersja}
          oczekiwane={oczekiwane}
          zmien={ustawOczekiwane}
          blad={bladPola(zapis, 'oczekiwane')}
        />
        <Zaznaczenie
          etykieta="Dokument jest fikcyjny i nie ma prawdziwych danych"
          checked={fikcyjna}
          onChange={(e) => ustawFikcyjna(e.target.checked)}
          blad={bladPola(zapis, 'fikcyjna')}
        />
        <div className="przyciski">
          <Zapisz trwa={zapis.trwa}>Zapisz dokument</Zapisz>
          <button type="button" className="przycisk przycisk--drugi" onClick={zamknij} disabled={zapis.trwa}>Anuluj</button>
        </div>
      </Formularz>
    </section>
  );
}

export function DokumentyTestowe() {
  const umowy = useDane<UmowaTestowaNaLiscie[]>('/api/redakcja/umowy-testowe');
  const listy = useDane<ListaKontrolna[]>('/api/redakcja/listy');
  const [otwarta, ustawOtwarta] = useState<UmowaTestowaSzczegoly | 'nowa'>();
  const zapis = useZapis();
  const zapisFormularza = useZapis();
  const otworz = (u?: UmowaTestowaSzczegoly | 'nowa') => {
    ustawOtwarta(u);
    zapisFormularza.ustawWynik(undefined);
  };
  const ekspert = useRola('ekspert');
  const odswiez = () => void Promise.all([umowy.odswiez(), listy.odswiez()]);
  if (!umowy.dane || !listy.dane) {
    return (
      <>
        <h1>Dokumenty testowe</h1>
        <Ladowanie blad={umowy.blad ?? listy.blad} ponow={odswiez} />
      </>
    );
  }
  const nazwaListy = (id: string) => listy.dane!.find((l) => l.id === id)?.nazwa ?? id;
  const mozna = listy.dane.some((l) => l.wersje.length > 0);
  return (
    <>
      <div className="naglowek">
        <h1>Dokumenty testowe</h1>
        {ekspert && mozna && !otwarta && (
          <button type="button" className="przycisk" onClick={() => otworz('nowa')}>Dodaj dokument</button>
        )}
      </div>
      <p>Fikcyjne umowy, na których sprawdzamy listy przed publikacją.</p>
      <BladOdswiezenia blad={umowy.blad ?? listy.blad} ponow={odswiez} />
      <Komunikat zapis={zapis} />
      {!mozna && <p>Najpierw dodaj listę i jej szkic.</p>}
      {umowy.dane.length === 0 ? (
        <p>Dodaj umowy testowe, aby uruchomić testy.</p>
      ) : (
        <Tabela opis="Dokumenty testowe" naglowki={['Dokument', 'Lista', 'Oczekiwane wyniki', ...(ekspert ? ['Zmiana'] : [])]}>
          {umowy.dane.map((u) => (
            <tr key={u.id}>
              <th scope="row">{u.nazwa}</th>
              <td>{nazwaListy(u.lista)}</td>
              <td>{u.punkty}</td>
              {ekspert && (
                <td>
                  <button
                    type="button"
                    className="link"
                    aria-label={`Zmień: ${u.nazwa}`}
                    disabled={zapis.trwa || zapisFormularza.trwa}
                    onClick={() =>
                      void zapis.zapisz(async () => {
                        otworz(await zadanie<UmowaTestowaSzczegoly>('GET', `/api/redakcja/umowy-testowe/${u.id}`));
                        return undefined;
                      })
                    }
                  >
                    Zmień
                  </button>
                </td>
              )}
            </tr>
          ))}
        </Tabela>
      )}
      {otwarta && (
        <FormularzUmowy
          key={otwarta === 'nowa' ? 'nowa' : `${otwarta.id}-${otwarta.rewizja}`}
          umowa={otwarta === 'nowa' ? undefined : otwarta}
          zapis={zapisFormularza}
          zablokowany={zapis.trwa}
          listy={listy.dane}
          zamknij={() => otworz()}
          odswiez={umowy.odswiez}
          gotowe={async (w) => {
            await umowy.odswiez();
            otworz();
            zapis.ustawWynik(w);
          }}
        />
      )}
    </>
  );
}
