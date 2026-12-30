import type { OrganizacjaDane, OrganizacjaSzczegoly, TypOrganizacji } from '@redacta/kontrakt';
import { useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { bladPola, Formularz, Komunikat, Pole, Wybor, Zapisz, type Zapis } from '../komponenty.tsx';
import { ANULUJ, TYPY } from '../komunikaty.ts';

const KODY_JEDNOSTEK = ['jednostka', 'jednostka_istnieje', 'stanowiska', 'osob_wiecej_niz_stanowisk'];
const KODY_POL = ['nazwa', 'nip', 'nip_istnieje', 'typ', 'kontakt', ...KODY_JEDNOSTEK];

interface Wiersz {
  klucz: number;
  id?: string;
  nazwa: string;
  stanowiska: string;
  zajete?: number;
}

/** Dane organizacji i jej jednostki ze stanowiskami: nowa organizacja albo zmiana istniejącej. */
export function FormularzOrganizacji({ poczatek, zapis, zablokowany = false, zapisz, odswiez, anuluj }: {
  poczatek?: OrganizacjaSzczegoly;
  zapis: Zapis;
  /** Zapisane dane czekają na udany odczyt, po którym formularz wczytuje się od nowa. */
  zablokowany?: boolean;
  zapisz: (dane: OrganizacjaDane) => void;
  odswiez?: () => void;
  /** Adres, na który prowadzi „Anuluj”. */
  anuluj?: string;
}) {
  const [pola, ustawPola] = useState({
    nazwa: poczatek?.nazwa ?? '',
    nip: poczatek?.nip ?? '',
    typ: poczatek?.typ ?? '',
    kontakt_nazwa: poczatek?.kontakt_nazwa ?? '',
    kontakt_email: poczatek?.kontakt_email ?? '',
    informatyk_nazwa: poczatek?.informatyk_nazwa ?? '',
    informatyk_email: poczatek?.informatyk_email ?? '',
  });
  const nastepny = useRef(poczatek?.jednostki.length ?? 1);
  // Na start 3 stanowiska na jednostkę (W-04 R2).
  const [jednostki, ustawJednostki] = useState<Wiersz[]>(
    () =>
      poczatek?.jednostki.map((j, klucz) => ({ ...j, klucz, stanowiska: String(j.stanowiska) })) ?? [
        { klucz: 0, nazwa: '', stanowiska: '3' },
      ],
  );
  const idBledu = useId();
  const bladJednostek = bladPola(zapis, ...KODY_JEDNOSTEK);
  const bladKontaktu = bladPola(zapis, 'kontakt');

  const pole = (nazwa: keyof typeof pola) => ({
    value: pola[nazwa],
    onChange: (e: { target: { value: string } }) => ustawPola((p) => ({ ...p, [nazwa]: e.target.value })),
  });
  const zmien = (klucz: number, zmiana: Partial<Wiersz>) =>
    ustawJednostki((lista) => lista.map((j) => (j.klucz === klucz ? { ...j, ...zmiana } : j)));

  const wyslij = () =>
    zapisz({
      ...pola,
      // Spacje i kreski z wklejonego NIP-u nie są błędem.
      nip: pola.nip.replace(/[\s-]/g, ''),
      typ: pola.typ as TypOrganizacji,
      jednostki: jednostki.map(({ id, nazwa, stanowiska }) => ({
        ...(id ? { id } : {}),
        nazwa,
        stanowiska: Number(stanowiska || 'brak'),
      })),
    });

  return (
    <Formularz zapis={zapis} zablokowany={zablokowany} wyslij={wyslij} aria-label="Dane organizacji">
      <Komunikat zapis={zapis} kodyPol={KODY_POL} {...(odswiez ? { odswiez } : {})} />
      <Pole etykieta="Nazwa organizacji" maxLength={200} {...pole('nazwa')} blad={bladPola(zapis, 'nazwa')} />
      <div className="siatka">
        <Wybor etykieta="Typ" {...pole('typ')} blad={bladPola(zapis, 'typ')}>
          <option value="" disabled>Wybierz</option>
          {Object.entries(TYPY).map(([w, n]) => (
            <option key={w} value={w}>{n}</option>
          ))}
        </Wybor>
        <Pole etykieta="NIP" inputMode="numeric" maxLength={20} {...pole('nip')} blad={bladPola(zapis, 'nip', 'nip_istnieje')} />
      </div>

      <fieldset aria-describedby={bladJednostek ? idBledu : undefined}>
        <legend>Jednostki i stanowiska</legend>
        {jednostki.map((j, i) => (
          <div className="jednostka" key={j.klucz}>
            <Pole
              etykieta={`Jednostka ${i + 1}`}
              maxLength={200}
              value={j.nazwa}
              onChange={(e) => zmien(j.klucz, { nazwa: e.target.value })}
            />
            <Pole
              etykieta={`Stanowiska, jednostka ${i + 1}`}
              type="number"
              min={1}
              max={10000}
              value={j.stanowiska}
              onChange={(e) => zmien(j.klucz, { stanowiska: e.target.value })}
              {...(j.zajete === undefined ? {} : { podpowiedz: `Zajęte: ${j.zajete}` })}
            />
            {!j.id && jednostki.length > 1 && (
              <button
                type="button"
                className="link"
                onClick={() => ustawJednostki((l) => l.filter((x) => x.klucz !== j.klucz))}
              >
                Usuń jednostkę {i + 1}
              </button>
            )}
          </div>
        ))}
        {bladJednostek && <p id={idBledu} className="pole__blad" role="alert">{bladJednostek}</p>}
        <button
          type="button"
          className="przycisk przycisk--drugi"
          onClick={() => {
            const klucz = nastepny.current++;
            ustawJednostki((l) => [...l, { klucz, nazwa: '', stanowiska: '3' }]);
          }}
        >
          Dodaj jednostkę
        </button>
      </fieldset>

      <fieldset aria-describedby={bladKontaktu ? `${idBledu}-kontakt` : undefined}>
        <legend>Kontakt</legend>
        <div className="siatka">
          <Pole etykieta="Osoba kontaktowa" maxLength={120} {...pole('kontakt_nazwa')} />
          <Pole etykieta="E-mail osoby kontaktowej" type="email" maxLength={254} {...pole('kontakt_email')} />
          <Pole etykieta="Informatyk" maxLength={120} {...pole('informatyk_nazwa')} />
          <Pole etykieta="E-mail informatyka" type="email" maxLength={254} {...pole('informatyk_email')} />
        </div>
        {bladKontaktu && <p id={`${idBledu}-kontakt`} className="pole__blad" role="alert">{bladKontaktu}</p>}
      </fieldset>
      <div className="przyciski">
        <Zapisz trwa={zapis.trwa}>{poczatek ? 'Zapisz organizację' : 'Dodaj organizację'}</Zapisz>
        {anuluj && <Link className="odnosnik" to={anuluj}>{ANULUJ}</Link>}
      </div>
    </Formularz>
  );
}
