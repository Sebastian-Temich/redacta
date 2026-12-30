import {
  dajeDostep, sciezkaOdrzucenia, sciezkaWiadomosci, type Oczekujacy, type WynikPrzypisania, type WynikWiadomosci,
} from '@redacta/kontrakt';
import { useLayoutEffect, useRef, useState } from 'react';
import { zadanie } from '../../api.ts';
import {
  BladOdswiezenia, Formularz, Komunikat, Ladowanie, Okno, sukces, Tabela, useZapis, uwaga, Zapisz, type Wynik,
} from '../../komponenty.tsx';
import { ANULUJ, czekaOd, maDostepDo, OCZEKUJACE, przypisanaBezDostepu, TYPY } from '../../komunikaty.ts';
import { nieaktualne, Przypisanie } from './Przypisanie.tsx';
import { useOczekujace } from './zrodlo.tsx';

function Odrzucenie({ osoba, zamknij, gotowe }: {
  osoba: Oczekujacy;
  zamknij: () => void;
  gotowe: (wynik: Wynik) => Promise<void>;
}) {
  const zapis = useZapis(OCZEKUJACE.awaria);
  const zamknijOkno = () => {
    if (!zapis.trwa) zamknij();
  };
  return (
    <Okno tytul={`${OCZEKUJACE.odrzuc}: ${osoba.imie_nazwisko}?`} zamknij={zamknijOkno}>
      <Formularz
        zapis={zapis}
        wyslij={() =>
          void zapis.zapisz(async () => {
            try {
              await zadanie('POST', sciezkaOdrzucenia(osoba.konto));
              await gotowe(sukces(OCZEKUJACE.odrzucona));
            } catch (blad) {
              if (!nieaktualne(blad)) throw blad;
              await gotowe(uwaga(OCZEKUJACE.zmienione));
            }
            return undefined;
          })
        }
      >
        <Komunikat zapis={zapis} />
        <p>{OCZEKUJACE.poOdrzuceniu}</p>
        <div className="przyciski">
          <Zapisz trwa={zapis.trwa} wToku={OCZEKUJACE.odrzucamy}>{OCZEKUJACE.odrzuc}</Zapisz>
          <button type="button" className="przycisk przycisk--drugi" onClick={zamknijOkno}>{ANULUJ}</button>
        </div>
      </Formularz>
    </Okno>
  );
}

/** Dostęp jest zapisany, brakuje samej wiadomości. Zostaje na ekranie, aż wiadomość wyjdzie. */
function BezWiadomosci({ osoba, wyslana }: { osoba: Oczekujacy; wyslana: () => void }) {
  const zapis = useZapis(OCZEKUJACE.nieWyslana);
  const ref = useRef<HTMLDivElement>(null);
  // Okno przypisania już zniknęło, więc fokus przechodzi na wynik.
  useLayoutEffect(() => ref.current?.focus(), []);
  return (
    <>
      <div ref={ref} tabIndex={-1} className="komunikat komunikat--uwaga" role="status">
        <p>
          {OCZEKUJACE.bezWiadomosci}
          <span className="adres">{osoba.imie_nazwisko}, {osoba.email}</span>
        </p>
        <button
          type="button"
          className="przycisk przycisk--drugi"
          aria-label={`${OCZEKUJACE.wyslijPonownie}: ${osoba.imie_nazwisko}`}
          aria-disabled={zapis.trwa || undefined}
          onClick={() =>
            void zapis.zapisz(async () => {
              const { wyslano } = await zadanie<WynikWiadomosci>('POST', sciezkaWiadomosci(osoba.konto));
              if (!wyslano) return { rodzaj: 'blad', kod: 'poczta', tekst: OCZEKUJACE.nieWyslana, odswiez: false };
              wyslana();
              return undefined;
            })
          }
        >
          {zapis.trwa ? OCZEKUJACE.wysylamy : OCZEKUJACE.wyslijPonownie}
        </button>
      </div>
      <Komunikat zapis={zapis} />
    </>
  );
}

function Wiersz({ o, przypisz, odrzuc }: { o: Oczekujacy; przypisz: () => void; odrzuc: () => void }) {
  const { dzien, ile } = czekaOd(o.od);
  const przycisk = (nazwa: string, klik: () => void) => (
    <button type="button" className="link" aria-label={`${nazwa}: ${o.imie_nazwisko}`} onClick={klik}>{nazwa}</button>
  );
  return (
    <tr>
      <th scope="row">
        {o.imie_nazwisko}
        <span className="adres">{o.email}</span>
        {o.ma_demo && <span className="stan stan--probna">{OCZEKUJACE.maDemo}</span>}
      </th>
      <td>
        {o.prosba?.organizacja ?? OCZEKUJACE.bezWyboru}
        {o.prosba?.nip && <span className="adres">{OCZEKUJACE.nip} {o.prosba.nip}</span>}
      </td>
      <td>{o.prosba && TYPY[o.prosba.rodzaj]}</td>
      <td>
        {dzien}
        <span className="adres">{ile}</span>
      </td>
      <td>
        {przycisk(OCZEKUJACE.przypisz, przypisz)}
        {/* Konto bez wyboru nie ma prośby, którą można odrzucić. */}
        {o.prosba && przycisk(OCZEKUJACE.odrzuc, odrzuc)}
      </td>
    </tr>
  );
}

export function Oczekujace() {
  const { dane, blad, odswiez } = useOczekujace();
  const zapis = useZapis();
  const [okno, ustawOkno] = useState<{ rodzaj: 'przypisz' | 'odrzuc'; osoba: Oczekujacy }>();
  const [bezWiadomosci, ustawBezWiadomosci] = useState<Oczekujacy[]>([]);
  const zamknij = () => ustawOkno(undefined);

  /** Lista i licznik odświeżają się przed zamknięciem okna, więc wynik widać razem z nową listą. */
  const zakoncz = async (wynik: Wynik | undefined, niepowiadomiona?: Oczekujacy) => {
    await odswiez();
    zamknij();
    // Razem z zamknięciem: przy otwartym oknie modalnym komunikat nie może dostać fokusu.
    if (niepowiadomiona) ustawBezWiadomosci((lista) => [...lista, niepowiadomiona]);
    zapis.ustawWynik(wynik);
  };
  const przypisana = async (osoba: Oczekujacy, { stan, wazna_do, wyslano }: WynikPrzypisania) => {
    // Bez dostępu wiadomość celowo nie wychodzi, więc nie ma czego ponawiać (E-005).
    if (!dajeDostep(stan)) return zakoncz(uwaga(przypisanaBezDostepu(stan)));
    if (!wyslano) return zakoncz(undefined, osoba);
    await zakoncz(sukces(stan === 'probna' && wazna_do ? maDostepDo(wazna_do) : OCZEKUJACE.maDostep));
  };
  const otworz = (rodzaj: 'przypisz' | 'odrzuc', osoba: Oczekujacy) => {
    zapis.ustawWynik(undefined);
    ustawOkno({ rodzaj, osoba });
  };

  return (
    <>
      <h1>{OCZEKUJACE.tytul}</h1>
      <Komunikat zapis={zapis} />
      {bezWiadomosci.map((osoba) => (
        <BezWiadomosci
          key={osoba.konto}
          osoba={osoba}
          wyslana={() => {
            ustawBezWiadomosci((lista) => lista.filter((x) => x !== osoba));
            zapis.ustawWynik(sukces(OCZEKUJACE.wyslana));
          }}
        />
      ))}
      {!dane ? (
        <Ladowanie blad={blad} ponow={() => void odswiez()} />
      ) : (
        <>
          <BladOdswiezenia blad={blad} ponow={() => void odswiez()} />
          {dane.length === 0 ? (
            <p>{OCZEKUJACE.pusta}</p>
          ) : (
            <Tabela opis={OCZEKUJACE.tytul} naglowki={OCZEKUJACE.kolumny}>
              {dane.map((o) => (
                <Wiersz key={o.konto} o={o} przypisz={() => otworz('przypisz', o)} odrzuc={() => otworz('odrzuc', o)} />
              ))}
            </Tabela>
          )}
        </>
      )}
      {okno?.rodzaj === 'przypisz' && (
        <Przypisanie
          osoba={okno.osoba}
          zamknij={zamknij}
          gotowe={(wynik) => przypisana(okno.osoba, wynik)}
          zmienione={() => zakoncz(uwaga(OCZEKUJACE.zmienione))}
        />
      )}
      {okno?.rodzaj === 'odrzuc' && <Odrzucenie osoba={okno.osoba} zamknij={zamknij} gotowe={zakoncz} />}
    </>
  );
}
