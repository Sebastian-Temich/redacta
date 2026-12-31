import {
  PEWNOSCI_RODZAJU, type ListaKontrolna, type PewnoscRodzaju, type UmowaTestowaNaLiscie, type UmowaTestowaSzczegoly,
  type WersjaListy,
} from '@redacta/kontrakt';
import { useState } from 'react';
import { BladZadania, zadanie } from '../api.ts';
import {
  BladOdswiezenia, bladPola, Formularz, Komunikat, Ladowanie, Pole, PoleTekstowe, sukces, Tabela, useDane, useZapis, Wybor,
  Zapisz, Zaznaczenie, type Dane, type Wynik, type Zapis,
} from '../komponenty.tsx';
import { BEZ_RODZAJU, NAZWY_PEWNOSCI, STANY_PUNKTU, WYNIKI_PUNKTU, ZAPISANO, type WynikPunktu } from '../komunikaty.ts';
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

type Oczekiwane = Record<string, WynikPunktu>;

/** Punkty najnowszej wersji listy, bo na niej powstaje następny szkic i jego testy. */
function OczekiwaneWyniki({ wersja, ogolna, oczekiwane, zmien, nieobowiazkowe, blad }: {
  wersja: Dane<WersjaListy>;
  ogolna: boolean;
  oczekiwane: Oczekiwane;
  zmien: (o: Oczekiwane) => void;
  /** Dokument z oczekiwanym rodzajem może nie mieć wyników punktów, więc wybór można cofnąć (W-19/R6). */
  nieobowiazkowe: boolean;
  blad: string | undefined;
}) {
  const wybierz = (id: string, wynik: string) => {
    const nowe = { ...oczekiwane };
    if (wynik) nowe[id] = wynik as WynikPunktu;
    else delete nowe[id];
    zmien(nowe);
  };
  // Punkty z pamięci mogą być nieaktualne, a zapis zostawia wyniki tylko tych punktów, które widać.
  if (!wersja.dane || !wersja.swieze) return <Ladowanie blad={wersja.blad} ponow={() => void wersja.odswiez()} />;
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
            onChange={(e) => wybierz(p.id, e.target.value)}
            blad={blad && !oczekiwane[p.id] ? blad : undefined}
          >
            <option value="" disabled={!nieobowiazkowe}>Wybierz</option>
            {WYNIKI_PUNKTU[ogolna ? 'ogolna' : 'szczegolowa'].map((w) => <option key={w} value={w}>{STANY_PUNKTU[w]}</option>)}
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
  const [oczekiwane, ustawOczekiwane] = useState<Oczekiwane>(umowa?.oczekiwane ?? {});
  const [rodzaj, ustawRodzaj] = useState<PewnoscRodzaju | ''>(umowa?.oczekiwany_rodzaj ?? '');
  const ogolna = listy.find((l) => l.id === lista)?.rodzaj === 'ogolna';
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
            // Bez punktów zapis skasowałby oczekiwane wyniki, których formularz nie pokazał.
            if (!wersja.dane || !wersja.swieze) throw new Error('brak punktów listy');
            const { punkty } = wersja.dane.tresc;
            const wpisane = punkty.filter((p) => oczekiwane[p.id]).length;
            // Kolejność błędów jak w formularzu; braki w pozostałych polach zgłasza API.
            if (nazwa.trim() && tekst.trim()) {
              if (!ogolna && wpisane === 0 && !rodzaj) throw new BladZadania(422, 'wynik_albo_rodzaj');
              if (wpisane < punkty.length && (wpisane > 0 || ogolna)) throw new BladZadania(422, 'oczekiwane');
              if (ogolna && punkty.length === 0) throw new BladZadania(422, 'oczekiwane');
            }
            const dane = {
              nazwa, tekst, fikcyjna,
              oczekiwane: Object.fromEntries(punkty.flatMap(({ id }) => (oczekiwane[id] ? [[id, oczekiwane[id]]] : []))),
              ...(ogolna ? {} : { oczekiwany_rodzaj: rodzaj || null }),
            };
            if (umowa) await zadanie('PUT', `/api/redakcja/umowy-testowe/${umowa.id}`, { ...dane, rewizja: umowa.rewizja });
            else await zadanie('POST', '/api/redakcja/umowy-testowe', { ...dane, lista, operacja });
            await gotowe(sukces(ZAPISANO));
            return undefined;
          })
        }
      >
        <Komunikat zapis={zapis} kodyPol={['nazwa_umowy', 'tekst_umowy', 'fikcyjna', 'wynik_albo_rodzaj']} odswiez={() => void odswiez().then(zamknij)} />
        <div className="siatka">
          <Wybor
            etykieta="Lista"
            value={lista}
            disabled={umowa !== undefined}
            onChange={(e) => {
              ustawListe(e.target.value);
              ustawOczekiwane({});
              ustawRodzaj('');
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
        {!ogolna && (
          <Wybor
            etykieta="Oczekiwany rodzaj dokumentu"
            podpowiedz="Czy Redacta ma rozpoznać w tym dokumencie rodzaj z tej listy. Gdy sprawdzasz tylko rozpoznanie, zostaw wyniki punktów puste."
            value={rodzaj}
            onChange={(e) => ustawRodzaj(e.target.value as PewnoscRodzaju | '')}
            blad={bladPola(zapis, 'wynik_albo_rodzaj')}
          >
            <option value="">{BEZ_RODZAJU}</option>
            {PEWNOSCI_RODZAJU.map((r) => <option key={r} value={r}>{NAZWY_PEWNOSCI[r]}</option>)}
          </Wybor>
        )}
        <OczekiwaneWyniki
          wersja={wersja}
          ogolna={ogolna}
          oczekiwane={oczekiwane}
          zmien={ustawOczekiwane}
          nieobowiazkowe={!ogolna}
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
          <button type="button" className="przycisk" disabled={!listy.swieze} onClick={() => otworz('nowa')}>
            Dodaj dokument
          </button>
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
                    // Z listy bierze się numer najnowszej wersji, a sam dokument jest odczytywany po kliknięciu.
                    disabled={zapis.trwa || zapisFormularza.trwa || !listy.swieze}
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
