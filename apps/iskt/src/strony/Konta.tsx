import type { KontoIskt, KontoIsktDane, RolaIskt, UstawieniaPublikacji, WynikZaproszenia } from '@redacta/kontrakt';
import { useId, useState } from 'react';
import { zadanie } from '../api.ts';
import {
  BladOdswiezenia, bladPola, Formularz, Komunikat, Ladowanie, Okno, Pole, sukces, Tabela, useDane, useZapis, Zapisz,
  Zaznaczenie, type Wynik,
} from '../komponenty.tsx';
import { ROLE_ISKT, ZAPISANO, zaproszenieWyslane } from '../komunikaty.ts';

function WyborRol({ role, zmien, blad }: { role: RolaIskt[]; zmien: (r: RolaIskt[]) => void; blad?: string | undefined }) {
  const id = useId();
  return (
    <fieldset aria-describedby={blad ? id : undefined}>
      <legend>Role</legend>
      {(Object.entries(ROLE_ISKT) as [RolaIskt, string][]).map(([rola, nazwa]) => (
        <Zaznaczenie
          key={rola}
          etykieta={nazwa}
          checked={role.includes(rola)}
          onChange={(e) => zmien(e.target.checked ? [...role, rola] : role.filter((r) => r !== rola))}
        />
      ))}
      {blad && <p id={id} className="pole__blad" role="alert">{blad}</p>}
    </fieldset>
  );
}

function NoweKonto({ odswiez }: { odswiez: () => Promise<void> }) {
  const puste: KontoIsktDane = { email: '', imie_nazwisko: '', role: [] };
  const [konto, ustaw] = useState(puste);
  const zapis = useZapis();
  return (
    <Formularz
      zapis={zapis}
      aria-labelledby="nowe-konto"
      wyslij={() =>
        void zapis.zapisz(async () => {
          const { zaproszenie } = await zadanie<WynikZaproszenia>('POST', '/api/admin/konta', konto);
          await odswiez();
          ustaw(puste);
          return sukces(zaproszenie === 'wyslane' ? zaproszenieWyslane(konto.email.trim()) : ZAPISANO);
        })
      }
    >
      <h2 id="nowe-konto">Dodaj konto</h2>
      <Komunikat zapis={zapis} kodyPol={['email', 'osoba_istnieje', 'imie_nazwisko', 'rola']} />
      <div className="siatka">
        <Pole
          etykieta="Imię i nazwisko"
          maxLength={120}
          value={konto.imie_nazwisko}
          onChange={(e) => ustaw({ ...konto, imie_nazwisko: e.target.value })}
          blad={bladPola(zapis, 'imie_nazwisko')}
        />
        <Pole
          etykieta="E-mail"
          type="email"
          maxLength={254}
          value={konto.email}
          onChange={(e) => ustaw({ ...konto, email: e.target.value })}
          blad={bladPola(zapis, 'email', 'osoba_istnieje')}
        />
      </div>
      <WyborRol role={konto.role} zmien={(role) => ustaw({ ...konto, role })} blad={bladPola(zapis, 'rola')} />
      <Zapisz trwa={zapis.trwa}>Dodaj konto</Zapisz>
    </Formularz>
  );
}

function ZmianaKonta({ konto, odswiez, zamknij, gotowe }: {
  konto: KontoIskt;
  odswiez: () => Promise<void>;
  zamknij: () => void;
  gotowe: (w: Wynik) => void;
}) {
  const [imie, ustawImie] = useState(konto.imie_nazwisko);
  const [role, ustawRole] = useState(konto.role);
  const zapis = useZapis();
  return (
    <Okno tytul={`Zmień konto: ${konto.imie_nazwisko}`} zamknij={() => !zapis.trwa && zamknij()}>
      <Formularz
        zapis={zapis}
        wyslij={() =>
          void zapis.zapisz(async () => {
            await zadanie('PUT', `/api/admin/konta/${konto.id}`, { imie_nazwisko: imie, role });
            await odswiez();
            gotowe(sukces(ZAPISANO));
            return undefined;
          })
        }
      >
        <Komunikat zapis={zapis} kodyPol={['imie_nazwisko']} odswiez={() => void odswiez().then(zamknij)} />
        <Pole
          etykieta="Imię i nazwisko"
          maxLength={120}
          value={imie}
          onChange={(e) => ustawImie(e.target.value)}
          blad={bladPola(zapis, 'imie_nazwisko')}
        />
        <WyborRol role={role} zmien={ustawRole} />
        <p>Konto bez żadnej roli nie ma dostępu do panelu.</p>
        <div className="przyciski">
          <Zapisz trwa={zapis.trwa}>Zapisz</Zapisz>
          <button type="button" className="przycisk przycisk--drugi" onClick={zamknij} disabled={zapis.trwa}>Anuluj</button>
        </div>
      </Formularz>
    </Okno>
  );
}

/** W-06/R5: przed pierwszym klientem ISKT wyłącza zatwierdzanie własnych szkiców. */
function ZatwierdzanieWlasnych() {
  const { dane, blad, odswiez } = useDane<UstawieniaPublikacji>('/api/admin/ustawienia');
  const zapis = useZapis();
  return (
    <section className="ramka" aria-labelledby="publikacja-list">
      <h2 id="publikacja-list">Publikacja list</h2>
      {dane && <BladOdswiezenia blad={blad} ponow={() => void odswiez()} />}
      {!dane ? (
        <Ladowanie blad={blad} ponow={() => void odswiez()} />
      ) : (
        // Zapis od razu po zmianie, więc nie ma przycisku wysyłania.
        <Formularz zapis={zapis} zablokowany={blad !== undefined} wyslij={() => undefined} aria-labelledby="publikacja-list">
          <Komunikat zapis={zapis} />
          <Zaznaczenie
            etykieta="Autor może zatwierdzić własny szkic"
            podpowiedz="Wymaga roli zatwierdzającego i uzasadnienia, które trafia do dziennika."
            checked={dane.wlasne_szkice}
            onChange={(e) => {
              const wlasne_szkice = e.target.checked;
              void zapis.zapisz(async () => {
                await zadanie('PUT', '/api/admin/ustawienia', { wlasne_szkice } satisfies UstawieniaPublikacji);
                await odswiez();
                return sukces(ZAPISANO);
              });
            }}
          />
        </Formularz>
      )}
    </section>
  );
}

/** Do czego daje dostęp każda rola. */
const KOLUMNY_ROL: [RolaIskt, string][] = [
  ['administrator', 'Klienci i licencje'], ['ekspert', 'Listy kontrolne'], ['zatwierdzajacy', 'Zatwierdzanie list'],
];

export function Konta() {
  const { dane, blad, odswiez } = useDane<KontoIskt[]>('/api/admin/konta');
  const zapis = useZapis();
  const [zmieniane, ustawZmieniane] = useState<KontoIskt>();
  const zamknij = () => ustawZmieniane(undefined);
  return (
    <>
      <h1>Konta ISKT</h1>
      {!dane ? (
        <Ladowanie blad={blad} ponow={() => void odswiez()} />
      ) : (
        <>
          <BladOdswiezenia blad={blad} ponow={() => void odswiez()} />
          <Komunikat zapis={zapis} />
          <Tabela opis="Konta ISKT" naglowki={['Osoba', ...KOLUMNY_ROL.map(([, nazwa]) => nazwa), 'Konto', 'Zmiana']}>
            {dane.map((k) => (
              <tr key={k.id}>
                <th scope="row">
                  {k.imie_nazwisko}
                  <span className="adres">{k.email ?? 'brak adresu'}</span>
                </th>
                {KOLUMNY_ROL.map(([rola]) => <td key={rola}>{k.role.includes(rola) ? 'Tak' : 'Nie'}</td>)}
                <td>
                  <span className={`stan stan--${k.potwierdzone ? 'aktywna' : 'czeka'}`}>
                    {k.potwierdzone ? 'Aktywne' : 'Czeka na ustawienie hasła'}
                  </span>
                </td>
                <td>
                  <button
                    type="button"
                    className="link"
                    aria-label={`Zmień: ${k.imie_nazwisko}`}
                    onClick={() => ustawZmieniane(k)}
                  >
                    Zmień
                  </button>
                </td>
              </tr>
            ))}
          </Tabela>
          <p className="pole__opis">Konto bez uprawnień nie ma dostępu do panelu. Logowanie wymaga hasła i kodu z aplikacji.</p>
          <div className="kolumny">
            <NoweKonto odswiez={odswiez} />
            <ZatwierdzanieWlasnych />
          </div>
          {zmieniane && (
            <ZmianaKonta
              konto={zmieniane}
              odswiez={odswiez}
              zamknij={zamknij}
              gotowe={(w) => {
                zamknij();
                zapis.ustawWynik(w);
              }}
            />
          )}
        </>
      )}
    </>
  );
}
