import {
  sciezkaPrzypisania, type Oczekujacy, type OrganizacjaNaLiscie, type OrganizacjaSzczegoly, type RolaOsoby,
  type WynikPrzypisania,
} from '@redacta/kontrakt';
import { useState } from 'react';
import { BladZadania, zadanie } from '../../api.ts';
import {
  bladPola, Formularz, Komunikat, Ladowanie, Okno, Pole, useDane, useZapis, Wybor, Zapisz, type Dane,
} from '../../komponenty.tsx';
import { ANULUJ, OCZEKUJACE, ROLE_OSOB, TYPY, wolneStanowiska } from '../../komunikaty.ts';

const NOWA = 'nowa';
const KODY_POL = [
  'organizacja', 'brak_stanowisk', 'nazwa', 'typ', 'nip', 'nip_istnieje', 'jednostka', 'stanowiska', 'rola',
];
/** Ktoś inny zdążył rozpatrzyć prośbę albo usunięto konto lub jednostkę. */
export const nieaktualne = (blad: unknown) =>
  blad instanceof BladZadania && ['juz_rozpatrzona', 'nie_znaleziono'].includes(blad.kod);

function WyborJednostki({ szczegoly, value, onChange, blad }: {
  szczegoly: Dane<OrganizacjaSzczegoly>;
  value: string;
  onChange: (id: string) => void;
  blad: string | undefined;
}) {
  const { dane, blad: awaria, odswiez } = szczegoly;
  if (!dane) return <Ladowanie blad={awaria} ponow={() => void odswiez()} />;
  return (
    <Wybor
      etykieta={OCZEKUJACE.jednostka}
      podpowiedz={OCZEKUJACE.licencjaZostaje}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      blad={blad}
    >
      <option value="" disabled>{OCZEKUJACE.wybierz}</option>
      {dane.jednostki.map((j) => (
        <option key={j.id} value={j.id}>{wolneStanowiska(j.nazwa, Math.max(0, j.stanowiska - j.zajete))}</option>
      ))}
    </Wybor>
  );
}

/** Okno przypisania osoby do klienta z listy albo do nowej organizacji z danymi z prośby (W-23). */
export function Przypisanie({ osoba, zamknij, gotowe, zmienione }: {
  osoba: Oczekujacy;
  zamknij: () => void;
  gotowe: (wynik: WynikPrzypisania) => Promise<void>;
  zmienione: () => Promise<void>;
}) {
  const { prosba } = osoba;
  const klienci = useDane<OrganizacjaNaLiscie[]>('/api/admin/organizacje');
  const zapis = useZapis(OCZEKUJACE.awaria);
  const [organizacja, ustawOrganizacje] = useState(prosba?.organizacja_id ?? '');
  // Organizacja z prośby jest znana od razu, więc jej jednostki wczytują się razem z listą klientów.
  const szczegoly = useDane<OrganizacjaSzczegoly>(
    organizacja && organizacja !== NOWA ? `/api/admin/organizacje/${organizacja}` : undefined,
  );
  const [jednostka, ustawJednostke] = useState('');
  const [rola, ustawRole] = useState<RolaOsoby>('uzytkownik');
  // Na start 3 stanowiska na jednostkę (W-04 R2).
  const [nowa, ustawNowa] = useState({
    nazwa: prosba?.organizacja ?? '', typ: prosba?.rodzaj ?? '', nip: prosba?.nip ?? '', jednostka: '', stanowiska: '3',
  });
  const pole = (nazwa: keyof typeof nowa) => ({
    value: nowa[nazwa],
    onChange: (e: { target: { value: string } }) => ustawNowa((n) => ({ ...n, [nazwa]: e.target.value })),
  });
  const zamknijOkno = () => {
    if (!zapis.trwa) zamknij();
  };

  const wyslij = () =>
    void zapis.zapisz(async () => {
      if (!organizacja || (organizacja !== NOWA && !jednostka)) throw new BladZadania(422, 'organizacja');
      try {
        const wynik = await zadanie<WynikPrzypisania>('POST', sciezkaPrzypisania(osoba.konto), {
          rola,
          ...(organizacja === NOWA
            // Spacje i kreski z wklejonego NIP-u nie są błędem.
            ? { nowa: { ...nowa, nip: nowa.nip.replace(/[\s-]/g, ''), stanowiska: Number(nowa.stanowiska || 'brak') } }
            : { jednostka_id: jednostka }),
        });
        await gotowe(wynik);
      } catch (blad) {
        if (blad instanceof BladZadania && blad.kod === 'brak_stanowisk') {
          return { rodzaj: 'blad', kod: blad.kod, tekst: OCZEKUJACE.brakStanowisk, odswiez: false };
        }
        if (!nieaktualne(blad)) throw blad;
        await zmienione();
      }
      return undefined;
    });

  const bladWyboru = bladPola(zapis, 'organizacja');
  return (
    <Okno tytul={`${OCZEKUJACE.przypisz}: ${osoba.imie_nazwisko}`} zamknij={zamknijOkno}>
      <Formularz zapis={zapis} wyslij={wyslij}>
        <Komunikat zapis={zapis} kodyPol={KODY_POL} />
        {!klienci.dane ? (
          <Ladowanie blad={klienci.blad} ponow={() => void klienci.odswiez()} />
        ) : (
          <>
            <Wybor
              etykieta={OCZEKUJACE.organizacja}
              {...(prosba?.organizacja_id && organizacja === prosba.organizacja_id ? { podpowiedz: OCZEKUJACE.znanyNip } : {})}
              value={organizacja}
              onChange={(e) => {
                ustawOrganizacje(e.target.value);
                ustawJednostke('');
                zapis.ustawWynik(undefined);
              }}
              blad={organizacja ? undefined : bladWyboru}
            >
              <option value="" disabled>{OCZEKUJACE.wybierz}</option>
              <option value={NOWA}>{OCZEKUJACE.nowa}</option>
              <optgroup label={OCZEKUJACE.klienci}>
                {/* Do osoby indywidualnej nikogo się nie dodaje (R8). */}
                {klienci.dane.filter((k) => k.typ !== 'osoba').map((k) => <option key={k.id} value={k.id}>{k.nazwa}</option>)}
              </optgroup>
            </Wybor>
            {organizacja === NOWA && (
              <>
                <Pole
                  etykieta={OCZEKUJACE.nazwa}
                  podpowiedz={OCZEKUJACE.demoDlaNowej}
                  maxLength={200}
                  {...pole('nazwa')}
                  blad={bladPola(zapis, 'nazwa')}
                />
                <div className="siatka siatka--daty">
                  <Wybor etykieta={OCZEKUJACE.typ} {...pole('typ')} blad={bladPola(zapis, 'typ')}>
                    <option value="" disabled>{OCZEKUJACE.wybierz}</option>
                    {Object.entries(TYPY).map(([typ, nazwa]) => <option key={typ} value={typ}>{nazwa}</option>)}
                  </Wybor>
                  <Pole
                    etykieta={OCZEKUJACE.nip}
                    inputMode="numeric"
                    maxLength={20}
                    {...pole('nip')}
                    blad={bladPola(zapis, 'nip', 'nip_istnieje')}
                  />
                  <Pole
                    etykieta={OCZEKUJACE.pierwszaJednostka}
                    maxLength={200}
                    {...pole('jednostka')}
                    blad={bladPola(zapis, 'jednostka')}
                  />
                  <Pole
                    etykieta={OCZEKUJACE.stanowiska}
                    type="number"
                    min={1}
                    max={10000}
                    {...pole('stanowiska')}
                    blad={bladPola(zapis, 'stanowiska')}
                  />
                </div>
              </>
            )}
            {organizacja && organizacja !== NOWA && (
              <WyborJednostki
                key={organizacja}
                szczegoly={szczegoly}
                value={jednostka}
                onChange={ustawJednostke}
                blad={bladWyboru ?? bladPola(zapis, 'brak_stanowisk')}
              />
            )}
            <Wybor
              etykieta={OCZEKUJACE.rola}
              value={rola}
              onChange={(e) => ustawRole(e.target.value as RolaOsoby)}
              blad={bladPola(zapis, 'rola')}
            >
              {Object.entries(ROLE_OSOB).map(([r, nazwa]) => <option key={r} value={r}>{nazwa}</option>)}
            </Wybor>
          </>
        )}
        <div className="przyciski">
          {klienci.dane && <Zapisz trwa={zapis.trwa} wToku={OCZEKUJACE.przypisujemy}>{OCZEKUJACE.przypisz}</Zapisz>}
          <button type="button" className="przycisk przycisk--drugi" onClick={zamknijOkno}>{ANULUJ}</button>
        </div>
      </Formularz>
    </Okno>
  );
}
