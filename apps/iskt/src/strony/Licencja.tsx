import type { LicencjaDane, NazwaListy, OrganizacjaSzczegoly, RodzajLicencji } from '@redacta/kontrakt';
import { useId, useState } from 'react';
import { zadanie } from '../api.ts';
import {
  bladPola, Formularz, Komunikat, Ladowanie, Pole, sukces, uwaga, Wybor, Zapisz, Zaznaczenie, type Dane, type Zapis,
} from '../komponenty.tsx';
import { data, dzisWWarszawie, SZKIC, ZAPISANO } from '../komunikaty.ts';

const KODY_POL = ['daty', 'pokaz_za_dlugi', 'brak_umowy', 'umowa_z_przyszlosci', 'listy'];

export function Licencja({ o, nazwyList, zapis, zablokowany, odswiez, poKonflikcie }: {
  o: OrganizacjaSzczegoly;
  nazwyList: Dane<NazwaListy[]>;
  zapis: Zapis;
  /** Zapisane dane czekają na udany odczyt, po którym formularz wczytuje się od nowa. */
  zablokowany: boolean;
  odswiez: () => Promise<void>;
  poKonflikcie: () => void;
}) {
  const l = o.licencja;
  const [pokazowy, ustawPokazowy] = useState(l.rodzaj === 'pokazowa');
  const [rodzaj, ustawRodzaj] = useState<Exclude<RodzajLicencji, 'pokazowa'>>(l.rodzaj === 'aktywna' ? 'aktywna' : 'szkic');
  const [od, ustawOd] = useState(l.wazna_od ?? dzisWWarszawie());
  const [doDnia, ustawDo] = useState(l.wazna_do ?? '');
  const [podpisana, ustawPodpisana] = useState(l.umowa_data !== null);
  const [dataUmowy, ustawDateUmowy] = useState(l.umowa_data ?? '');
  const [listy, ustawListy] = useState(l.listy);
  const idList = useId();
  const bladList = bladPola(zapis, 'listy');

  const wyslij = () =>
    void zapis.zapisz(async () => {
      const dane: LicencjaDane = {
        wersja: l.wersja,
        rodzaj: pokazowy ? 'pokazowa' : rodzaj,
        wazna_od: od || null,
        wazna_do: doDnia || null,
        // Dostęp pokazowy nigdy nie zapisuje umowy jako podpisanej (W-05 R9).
        umowa_data: podpisana && !pokazowy ? dataUmowy || null : null,
        listy,
      };
      await zadanie('PUT', `/api/admin/organizacje/${o.id}/licencja`, dane);
      await odswiez();
      return dane.rodzaj === 'szkic' ? uwaga(SZKIC) : sukces(ZAPISANO);
    });

  return (
    <section className="ramka" aria-labelledby="licencja">
      <h2 id="licencja">Licencja</h2>
      <Formularz zapis={zapis} zablokowany={zablokowany} wyslij={wyslij} aria-label="Licencja">
        <Komunikat zapis={zapis} kodyPol={KODY_POL} odswiez={poKonflikcie} />
        <Zaznaczenie
          etykieta="Dostęp pokazowy"
          podpowiedz={
            l.pokaz_od
              ? `Najwyżej 30 dni od pierwszego włączenia (${data(l.pokaz_od)}), tylko na dokumentach fikcyjnych.`
              : 'Najwyżej 30 dni, tylko na dokumentach fikcyjnych.'
          }
          checked={pokazowy}
          onChange={(e) => ustawPokazowy(e.target.checked)}
        />
        {pokazowy ? (
          <Wybor etykieta="Stan licencji" disabled value="pokazowa">
            <option value="pokazowa">Próbna</option>
          </Wybor>
        ) : (
          <Wybor etykieta="Stan licencji" value={rodzaj} onChange={(e) => ustawRodzaj(e.target.value as typeof rodzaj)}>
            <option value="szkic">Szkic</option>
            <option value="aktywna">Aktywna</option>
          </Wybor>
        )}
        <div className="siatka siatka--daty">
          <Pole etykieta="Ważna od" type="date" value={od} onChange={(e) => ustawOd(e.target.value)} />
          <Pole
            etykieta="Ważna do"
            type="date"
            value={doDnia}
            onChange={(e) => ustawDo(e.target.value)}
            blad={bladPola(zapis, 'daty', 'pokaz_za_dlugi')}
          />
        </div>
        <Zaznaczenie
          etykieta="Umowa powierzenia podpisana"
          disabled={pokazowy}
          checked={podpisana && !pokazowy}
          onChange={(e) => {
            ustawPodpisana(e.target.checked);
            if (e.target.checked && !dataUmowy) ustawDateUmowy(dzisWWarszawie());
          }}
          blad={bladPola(zapis, 'brak_umowy')}
        />
        {podpisana && !pokazowy && (
          <Pole
            etykieta="Data podpisania umowy"
            type="date"
            value={dataUmowy}
            onChange={(e) => ustawDateUmowy(e.target.value)}
            blad={bladPola(zapis, 'umowa_z_przyszlosci')}
          />
        )}
        <fieldset aria-describedby={bladList ? idList : undefined}>
          <legend>Listy kontrolne</legend>
          {(!nazwyList.dane || nazwyList.blad) && <Ladowanie blad={nazwyList.blad} ponow={() => void nazwyList.odswiez()} />}
          {nazwyList.dane?.map(({ id, nazwa }) => (
            <Zaznaczenie
              key={id}
              etykieta={nazwa}
              checked={listy.includes(id)}
              onChange={(e) => ustawListy((s) => (e.target.checked ? [...s, id] : s.filter((x) => x !== id)))}
            />
          ))}
          {bladList && <p id={idList} className="pole__blad" role="alert">{bladList}</p>}
        </fieldset>
        <Zapisz trwa={zapis.trwa}>Zapisz licencję</Zapisz>
      </Formularz>
    </section>
  );
}
