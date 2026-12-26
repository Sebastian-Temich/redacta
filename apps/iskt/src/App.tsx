import { NavLink, Route, Routes } from 'react-router';
import { strony as wszystkieStrony, type Strona } from './strony.tsx';

function NieZnaleziono() {
  return (
    <>
      <h1>Nie ma takiej strony</h1>
      <p>Wybierz pozycję z menu.</p>
    </>
  );
}

export function App({ strony = wszystkieStrony }: { strony?: Strona[] }) {
  return (
    <>
      <header>
        <img src="/iskt/logo.svg" alt="Redacta" />
        <nav aria-label="Główna">
          {strony.map(
            (s) =>
              s.etykieta && (
                <NavLink key={s.sciezka} to={s.sciezka} end={s.sciezka === '/'}>
                  {s.etykieta}
                </NavLink>
              ),
          )}
        </nav>
      </header>
      <main>
        <Routes>
          {strony.map((s) => (
            <Route key={s.sciezka} path={s.sciezka} element={<s.Widok />} />
          ))}
          <Route path="*" element={<NieZnaleziono />} />
        </Routes>
      </main>
    </>
  );
}
