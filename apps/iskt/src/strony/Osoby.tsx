import type { OrganizacjaSzczegoly, OsobaDane, OsobaNaLiscie, RolaOsoby, WynikZaproszenia } from '@redacta/kontrakt';
import { useState } from 'react';
import { zadanie } from '../api.ts';
import {
  bladPola, Formularz, Komunikat, Okno, Pole, sukces, Tabela, useZapis, uwaga, Wybor, Zapisz, type Wynik,
} from '../komponenty.tsx';
import { ROLE_OSOB, ZAPISANO, ZAPROSZENIE_BLAD, zaproszenieWyslane } from '../komunikaty.ts';

const KODY_POL = ['imie_nazwisko', 'email', 'rola', 'osoba_istnieje', 'osoba_w_innej_organizacji'];

const wynikZaproszenia = ({ zaproszenie }: WynikZaproszenia, email: string): Wynik =>
  zaproszenie === 'wyslane'
    ? sukces(zaproszenieWyslane(email))
    : zaproszenie === 'blad'
      ? uwaga(ZAPROSZENIE_BLAD)
      : sukces(ZAPISANO);

function konto(o: OsobaNaLiscie): string {
  if (o.stan === 'aktywna') return 'Aktywne';
  if (o.stan === 'cofnieta') return 'Dostęp cofnięty';
  if (o.zaproszenie?.wysylka !== 'wyslane') return 'Zaproszenie nie wyszło';
  return new Date(o.zaproszenie.wazne_do) > new Date() ? 'Czeka na rejestrację' : 'Zaproszenie wygasło';
}

const KOLORY_KONTA: Partial<Record<OsobaNaLiscie['stan'], string>> = { aktywna: 'aktywna', cofnieta: 'szkic' };

type Props = { o: OrganizacjaSzczegoly; odswiez: () => Promise<void> };

function WyborJednostki({ o, value, onChange }: { o: OrganizacjaSzczegoly; value: string; onChange: (id: string) => void }) {
  return (
    <Wybor etykieta="Jednostka" value={value} onChange={(e) => onChange(e.target.value)}>
      {o.jednostki.map((j) => (
        <option key={j.id} value={j.id}>{`${j.nazwa} (zajęte ${j.zajete} z ${j.stanowiska})`}</option>
      ))}
    </Wybor>
  );
}

function WyborRoli({ value, onChange, blad }: { value: RolaOsoby; onChange: (r: RolaOsoby) => void; blad?: string | undefined }) {
  return (
    <Wybor etykieta="Rola" value={value} onChange={(e) => onChange(e.target.value as RolaOsoby)} blad={blad}>
      {Object.entries(ROLE_OSOB).map(([r, n]) => (
        <option key={r} value={r}>{n}</option>
      ))}
    </Wybor>
  );
}

function NowaOsoba({ o, odswiez }: Props) {
  const pusta = (): OsobaDane => ({ jednostka_id: o.jednostki[0]?.id ?? '', imie_nazwisko: '', email: '', rola: 'uzytkownik' });
  const [osoba, ustaw] = useState(pusta);
  const zapis = useZapis();
  const zmien = (z: Partial<OsobaDane>) => ustaw((s) => ({ ...s, ...z }));
  return (
    <Formularz
      zapis={zapis}
      aria-labelledby="nowa-osoba"
      wyslij={() =>
        void zapis.zapisz(async () => {
          const wynik = await zadanie<WynikZaproszenia>('POST', '/api/admin/osoby', osoba);
          await odswiez();
          ustaw({ ...pusta(), jednostka_id: osoba.jednostka_id });
          return wynikZaproszenia(wynik, osoba.email.trim());
        })
      }
    >
      <h3 id="nowa-osoba">Dodaj osobę</h3>
      <Komunikat zapis={zapis} kodyPol={KODY_POL} odswiez={() => void odswiez().then(() => zapis.ustawWynik(undefined))} />
      <div className="siatka">
        <Pole
          etykieta="Imię i nazwisko"
          maxLength={120}
          value={osoba.imie_nazwisko}
          onChange={(e) => zmien({ imie_nazwisko: e.target.value })}
          blad={bladPola(zapis, 'imie_nazwisko')}
        />
        <Pole
          etykieta="E-mail osoby"
          type="email"
          maxLength={254}
          value={osoba.email}
          onChange={(e) => zmien({ email: e.target.value })}
          blad={bladPola(zapis, 'email', 'osoba_istnieje', 'osoba_w_innej_organizacji')}
        />
        <WyborJednostki o={o} value={osoba.jednostka_id} onChange={(jednostka_id) => zmien({ jednostka_id })} />
        <WyborRoli value={osoba.rola} onChange={(rola) => zmien({ rola })} blad={bladPola(zapis, 'rola')} />
      </div>
      <p>Wyślemy zaproszenie z linkiem do rejestracji. Dostęp zadziała, gdy osoba założy konto z tym adresem i go potwierdzi.</p>
      <Zapisz trwa={zapis.trwa}>Nadaj dostęp</Zapisz>
    </Formularz>
  );
}

function ZmianaOsoby({ o, osoba, odswiez, zamknij, gotowe }: Props & {
  osoba: OsobaNaLiscie;
  zamknij: () => void;
  gotowe: (w: Wynik) => void;
}) {
  const [jednostka, ustawJednostke] = useState(osoba.jednostka_id);
  const [rola, ustawRole] = useState(osoba.rola);
  const zapis = useZapis();
  return (
    <Okno tytul={`Zmień: ${osoba.imie_nazwisko}`} zamknij={() => !zapis.trwa && zamknij()}>
      <Formularz
        zapis={zapis}
        wyslij={() =>
          void zapis.zapisz(async () => {
            await zadanie('PUT', `/api/admin/osoby/${osoba.id}`, { jednostka_id: jednostka, rola });
            await odswiez();
            gotowe(sukces(ZAPISANO));
            return undefined;
          })
        }
      >
        <Komunikat zapis={zapis} odswiez={() => void odswiez().then(zamknij)} />
        <WyborJednostki o={o} value={jednostka} onChange={ustawJednostke} />
        <WyborRoli value={rola} onChange={ustawRole} />
        <div className="przyciski">
          <Zapisz trwa={zapis.trwa}>Zapisz</Zapisz>
          <button type="button" className="przycisk przycisk--drugi" onClick={zamknij} disabled={zapis.trwa}>Anuluj</button>
        </div>
      </Formularz>
    </Okno>
  );
}

export function Osoby({ o, swieze, odswiez }: Props & {
  /** Zapamiętane dane można już czytać, ale „Zmień” czeka na świeże, bo z nich zaczyna formularz. */
  swieze: boolean;
}) {
  const zapis = useZapis();
  const [okno, ustawOkno] = useState<{ rodzaj: 'cofnij' | 'zmien'; osoba: OsobaNaLiscie }>();
  const zamknij = () => ustawOkno(undefined);
  const nazwy = new Map(o.jednostki.map((j) => [j.id, j.nazwa]));

  const wykonaj = (osoba: OsobaNaLiscie, czynnosc: 'cofnij' | 'przywroc' | 'zaproszenie') =>
    zapis.zapisz(async () => {
      const wynik = await zadanie<WynikZaproszenia>('POST', `/api/admin/osoby/${osoba.id}/${czynnosc}`);
      await odswiez();
      return czynnosc === 'zaproszenie' ? wynikZaproszenia(wynik, osoba.email) : sukces(ZAPISANO);
    });

  return (
    <section aria-labelledby="osoby">
      <h2 id="osoby">Osoby z dostępem</h2>
      <Komunikat zapis={zapis} odswiez={() => void odswiez().then(() => zapis.ustawWynik(undefined))} />
      {o.osoby.length === 0 ? (
        <p>Nie ma jeszcze osób. Dodaj pierwszą osobę.</p>
      ) : (
        <Tabela opis="Osoby z dostępem" naglowki={['Osoba', 'Jednostka', 'Rola', 'Konto', 'Dostęp']}>
          {o.osoby.map((osoba) => {
            const przycisk = (nazwa: string, klik: () => void, czeka = false) => (
              <button
                type="button"
                className="link"
                disabled={zapis.trwa || czeka}
                aria-label={`${nazwa}: ${osoba.imie_nazwisko}`}
                onClick={klik}
              >
                {nazwa}
              </button>
            );
            return (
              <tr key={osoba.id}>
                <th scope="row">
                  {osoba.imie_nazwisko}
                  <span className="adres">{osoba.email}</span>
                </th>
                <td>{nazwy.get(osoba.jednostka_id)}</td>
                <td>{ROLE_OSOB[osoba.rola]}</td>
                <td>
                  <span className={`stan stan--${KOLORY_KONTA[osoba.stan] ?? 'czeka'}`}>{konto(osoba)}</span>
                  {osoba.stan === 'zaproszona' && przycisk('Wyślij ponownie', () => void wykonaj(osoba, 'zaproszenie'))}
                </td>
                <td>
                  {osoba.stan === 'cofnieta'
                    ? przycisk('Przywróć', () => void wykonaj(osoba, 'przywroc'))
                    : przycisk('Cofnij', () => ustawOkno({ rodzaj: 'cofnij', osoba }))}
                  {przycisk('Zmień', () => ustawOkno({ rodzaj: 'zmien', osoba }), !swieze)}
                </td>
              </tr>
            );
          })}
        </Tabela>
      )}
      <NowaOsoba o={o} odswiez={odswiez} />
      {okno?.rodzaj === 'cofnij' && (
        <Okno tytul={`Cofnąć dostęp: ${okno.osoba.imie_nazwisko}?`} zamknij={zamknij}>
          <p>Dostęp zgaśnie od razu, a stanowisko się zwolni.</p>
          <div className="przyciski">
            <button
              type="button"
              className="przycisk"
              onClick={() => {
                zamknij();
                void wykonaj(okno.osoba, 'cofnij');
              }}
            >
              Cofnij dostęp
            </button>
            <button type="button" className="przycisk przycisk--drugi" onClick={zamknij}>Anuluj</button>
          </div>
        </Okno>
      )}
      {okno?.rodzaj === 'zmien' && (
        <ZmianaOsoby
          o={o}
          osoba={okno.osoba}
          odswiez={odswiez}
          zamknij={zamknij}
          gotowe={(w) => {
            zamknij();
            zapis.ustawWynik(w);
          }}
        />
      )}
    </section>
  );
}
