import { NavLink, Route, Routes } from 'react-router';
import { Komunikat, useZapis } from './komponenty.tsx';
import { BLAD_POLACZENIA, BRAK_UPRAWNIEN } from './komunikaty.ts';
import { Brama, Role, useSesja } from './sesja.tsx';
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

export function App({ strony = wszystkieStrony }: { strony?: Strona[] }) {
  const s = useSesja();
  const wylogowanie = useZapis(BLAD_POLACZENIA);
  const zalogowana = s.sesja.etap === 'zalogowana';
  const role = s.sesja.etap === 'zalogowana' && s.sesja.stan.drugi_skladnik ? s.sesja.stan.role : [];
  const dostepna = (strona: Strona) => !strona.role || strona.role.some((r) => role.includes(r));
  return (
    <>
      <header>
        <img src="/iskt/logo.svg" alt="Redacta" />
        <nav aria-label="Główna">
          {strony.map(
            (strona) =>
              strona.etykieta &&
              dostepna(strona) && (
                <NavLink key={strona.sciezka} to={strona.sciezka} end={strona.sciezka === '/'}>
                  {strona.etykieta}
                </NavLink>
              ),
          )}
        </nav>
        {zalogowana && (
          <button
            type="button"
            className="wyloguj"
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
        <p>Panel wewnętrzny ISKT. Treści dokumentów klientów nie są tu dostępne.</p>
      </header>
      <main>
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
    </>
  );
}
