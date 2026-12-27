import { SCIEZKI_SESJI, type OdpowiedzSesji, type OdpowiedzTotp, type RolaIskt, type StanSesji } from '@redacta/kontrakt';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { BladZadania, nasluchuj, tokeny, zadanie, zapamietaj, zapomnij } from './api.ts';
import { Formularz, Komunikat, Ladowanie, Pole, useZapis, Zapisz } from './komponenty.tsx';
import { BLAD_ODCZYTU, BLAD_POLACZENIA, BRAK_UPRAWNIEN } from './komunikaty.ts';

export type Sesja =
  | { etap: 'sprawdzanie' | 'blad' | 'brak' | 'wygasla' }
  | { etap: 'zalogowana'; stan: StanSesji };

/** Role zalogowanej osoby: strona ukrywa czynności, których API i tak by odmówiło. */
export const Role = createContext<readonly RolaIskt[]>([]);
export const useRola = (rola: RolaIskt) => useContext(Role).includes(rola);

/** Sesja panelu. Odczyt przy starcie, a potem po każdej odmowie z powodu roli albo drugiego składnika. */
export function useSesja() {
  const [sesja, ustaw] = useState<Sesja>(() => ({ etap: tokeny() ? 'sprawdzanie' : 'brak' }));

  const sprawdz = useCallback(async () => {
    if (!tokeny()) return;
    try {
      ustaw({ etap: 'zalogowana', stan: await zadanie<StanSesji>('GET', SCIEZKI_SESJI.stan) });
    } catch (blad) {
      if (!(blad instanceof BladZadania && blad.status === 401)) ustaw({ etap: 'blad' });
    }
  }, []);

  useEffect(() => {
    void sprawdz();
    return nasluchuj((z) => (z === 'koniec' ? ustaw({ etap: 'wygasla' }) : void sprawdz()));
  }, [sprawdz]);

  const wejdz = useCallback((o: OdpowiedzSesji) => {
    zapamietaj(o);
    ustaw({ etap: 'zalogowana', stan: o });
  }, []);

  const wyloguj = useCallback(async () => {
    const t = tokeny();
    try {
      await zadanie('POST', SCIEZKI_SESJI.wyloguj, { token_odnowienia: t?.token_odnowienia });
    } catch (blad) {
      // 401: sesji już nie ma. Przy awarii sesja działa dalej, więc nie udajemy wylogowania.
      if (!(blad instanceof BladZadania && blad.status === 401)) throw blad;
    }
    zapomnij();
    ustaw({ etap: 'brak' });
  }, []);

  return { sesja, sprawdz, wejdz, wyloguj };
}

type Wejscie = (o: OdpowiedzSesji) => void;

function Logowanie({ wejdz, wygasla }: { wejdz: Wejscie; wygasla: boolean }) {
  const [email, ustawEmail] = useState('');
  const [haslo, ustawHaslo] = useState('');
  const zapis = useZapis(BLAD_POLACZENIA);
  return (
    <Formularz
      zapis={zapis}
      className="waski"
      aria-labelledby="logowanie"
      wyslij={() =>
        void zapis.zapisz(async () => {
          wejdz(await zadanie<OdpowiedzSesji>('POST', SCIEZKI_SESJI.zaloguj, { email, haslo }));
          return undefined;
        })
      }
    >
      <h2 id="logowanie">Zaloguj się</h2>
      {wygasla && !zapis.wynik && <p role="status">Sesja wygasła. Zaloguj się ponownie.</p>}
      <Komunikat zapis={zapis} />
      <Pole etykieta="E-mail" type="email" autoComplete="username" value={email} onChange={(e) => ustawEmail(e.target.value)} />
      <Pole
        etykieta="Hasło"
        type="password"
        autoComplete="current-password"
        value={haslo}
        onChange={(e) => ustawHaslo(e.target.value)}
      />
      <Zapisz trwa={zapis.trwa} wToku="Logujemy…">Zaloguj się</Zapisz>
    </Formularz>
  );
}

function KodTotp({ id, wejdz, etykieta }: { id?: string; wejdz: Wejscie; etykieta: string }) {
  const [kod, ustawKod] = useState('');
  const zapis = useZapis(BLAD_POLACZENIA);
  const bledny = zapis.wynik?.rodzaj === 'blad' && ['bledny_kod', 'niepoprawne_dane'].includes(zapis.wynik.kod);
  return (
    <Formularz
      zapis={zapis}
      aria-label={etykieta}
      wyslij={() =>
        void zapis.zapisz(async () => {
          wejdz(await zadanie<OdpowiedzSesji>('POST', SCIEZKI_SESJI.totpPotwierdz, { kod, ...(id ? { id } : {}) }));
          return undefined;
        })
      }
    >
      <Komunikat zapis={zapis} kodyPol={['bledny_kod', 'niepoprawne_dane']} />
      <Pole
        etykieta="Kod z aplikacji"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={7}
        value={kod}
        onChange={(e) => ustawKod(e.target.value)}
        blad={bledny ? 'Kod jest nieprawidłowy albo wygasł. Wpisz nowy kod z aplikacji.' : undefined}
      />
      <Zapisz trwa={zapis.trwa} wToku="Sprawdzamy…">Potwierdź</Zapisz>
    </Formularz>
  );
}

function NowyTotp({ wejdz }: { wejdz: Wejscie }) {
  const zapis = useZapis(BLAD_POLACZENIA);
  const [totp, ustawTotp] = useState<OdpowiedzTotp>();
  return (
    <section className="waski" aria-labelledby="totp">
      <h2 id="totp">Włącz logowanie z kodem</h2>
      <p>Panel wymaga hasła i kodu z aplikacji w telefonie, np. Google Authenticator albo Microsoft Authenticator.</p>
      <Komunikat zapis={zapis} />
      {totp ? (
        <>
          <p>Zeskanuj kod QR w aplikacji i wpisz 6 cyfr, które pokaże.</p>
          <img
            className="qr"
            src={`data:image/svg+xml;utf-8,${encodeURIComponent(totp.qr)}`}
            alt="Kod QR do aplikacji z kodami"
          />
          <p>
            Bez aparatu wpisz w aplikacji ten klucz: <code>{totp.sekret}</code>
          </p>
          <KodTotp id={totp.id} wejdz={wejdz} etykieta="Pierwszy kod" />
        </>
      ) : (
        <button
          type="button"
          className="przycisk"
          disabled={zapis.trwa}
          onClick={() =>
            void zapis.zapisz(async () => {
              ustawTotp(await zadanie<OdpowiedzTotp>('POST', SCIEZKI_SESJI.totpRozpocznij));
              return undefined;
            })
          }
        >
          Pokaż kod QR
        </button>
      )}
    </section>
  );
}

/** Ekrany przed wejściem do panelu. Strony z danymi pokazują się dopiero po haśle, roli i kodzie. */
export function Brama({ s, children }: { s: ReturnType<typeof useSesja>; children: ReactNode }) {
  const { sesja, sprawdz, wejdz } = s;
  if (sesja.etap === 'zalogowana' && sesja.stan.drugi_skladnik && sesja.stan.role.length > 0) return children;
  return (
    <>
      <h1>Panel ISKT</h1>
      {sesja.etap === 'sprawdzanie' && <p role="status">Sprawdzamy dostęp…</p>}
      {sesja.etap === 'blad' && <Ladowanie blad={BLAD_ODCZYTU} ponow={() => void sprawdz()} />}
      {(sesja.etap === 'brak' || sesja.etap === 'wygasla') && (
        <Logowanie wejdz={wejdz} wygasla={sesja.etap === 'wygasla'} />
      )}
      {sesja.etap === 'zalogowana' &&
        (sesja.stan.role.length === 0 ? (
          <p role="alert">{BRAK_UPRAWNIEN}</p>
        ) : sesja.stan.totp ? (
          <section className="waski" aria-labelledby="kod">
            <h2 id="kod">Wpisz kod</h2>
            <p>Otwórz aplikację z kodami w telefonie i wpisz 6 cyfr dla Redacty.</p>
            <KodTotp wejdz={wejdz} etykieta="Drugi krok logowania" />
          </section>
        ) : (
          <NowyTotp wejdz={wejdz} />
        ))}
    </>
  );
}
