import { useRef } from 'react';
import { NavLink, Route, Routes, ScrollRestoration } from 'react-router';
import { Komunikat, useZapis } from './komponenty.tsx';
import { BLAD_POLACZENIA, BRAK_UPRAWNIEN, DO_TRESCI, ileOsob } from './komunikaty.ts';
import { Brama, Role, useSesja } from './sesja.tsx';
import { useOczekujace, ZrodloOczekujacych } from './strony/oczekujace/zrodlo.tsx';
import { strony as wszystkieStrony, type Strona } from './strony.tsx';

function NieZnaleziono() {
  return (
    <>
      <h1>Nie ma takiej strony</h1>
      <p>Wybierz pozycję z menu.</p>
    </>
  );
}

function BrakUprawnien() {
  return (
    <>
      <h1>Brak dostępu</h1>
      <p role="alert">{BRAK_UPRAWNIEN}</p>
    </>
  );
}

function PozycjaMenu({ strona }: { strona: Strona }) {
  const { dane } = useOczekujace();
  const ile = strona.licznik ? (dane?.length ?? 0) : 0;
  return (
    <NavLink
      to={strona.sciezka}
      end={strona.sciezka === '/'}
      aria-label={ile > 0 ? `${strona.etykieta}, ${ileOsob(ile)}` : undefined}
    >
      {strona.etykieta}
      {ile > 0 && <> <span className="licznik">{ile}</span></>}
    </NavLink>
  );
}

export function App({ strony = wszystkieStrony }: { strony?: Strona[] }) {
  const s = useSesja();
  const wylogowanie = useZapis(BLAD_POLACZENIA);
  const zalogowana = s.sesja.etap === 'zalogowana';
  const role = s.sesja.etap === 'zalogowana' && s.sesja.stan.drugi_skladnik ? s.sesja.stan.role : [];
  const dostepna = (strona: Strona) => !strona.role || strona.role.some((r) => role.includes(r));
  const tresc = useRef<HTMLElement>(null);
  return (
    <ZrodloOczekujacych aktywne={role.includes('administrator')}>
      <a
        className="do-tresci"
        href="#tresc"
        onClick={(e) => {
          // Sam fokus, bez zmiany adresu: w adresie jest filtr, a przejście zatrzymałaby ochrona niezapisanych zmian.
          e.preventDefault();
          tresc.current?.focus();
        }}
      >
        {DO_TRESCI}
      </a>
      <header>
        <img src="/iskt/logo.svg" alt="Redacta" />
        <nav aria-label="Główna">
          {strony.map(
            (strona) => strona.etykieta && dostepna(strona) && <PozycjaMenu key={strona.sciezka} strona={strona} />,
          )}
        </nav>
        {zalogowana && (
          <button
            type="button"
            className="link wyloguj"
            disabled={wylogowanie.trwa}
            onClick={() =>
              void wylogowanie.zapisz(async () => {
                await s.wyloguj();
                return undefined;
              })
            }
          >
            Wyloguj się
          </button>
        )}
      </header>
      <main id="tresc" ref={tresc} tabIndex={-1}>
        <Komunikat zapis={wylogowanie} />
        <Brama s={s}>
          <Role value={role}>
            <Routes>
              {strony.map((strona) => (
                <Route
                  key={strona.sciezka}
                  path={strona.sciezka}
                  element={dostepna(strona) ? <strona.Widok /> : <BrakUprawnien />}
                />
              ))}
              <Route path="*" element={<NieZnaleziono />} />
            </Routes>
          </Role>
        </Brama>
      </main>
      {/* Nowa strona zaczyna się od góry, a „Wstecz” wraca do poprzedniego miejsca. */}
      <ScrollRestoration />
    </ZrodloOczekujacych>
  );
}
