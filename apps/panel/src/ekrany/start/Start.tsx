import type { Uprawnienia } from '@redacta/kontrakt';
import { Naglowek } from '../../komponenty.tsx';
import { useSesja } from '../../sesja/kontekst.ts';
import { data } from '../../teksty.ts';
import { zmianaListy } from '../konto/teksty.ts';
import { useKonto } from '../konto/useKonto.ts';
import { TEKSTY_PLANU, TEKSTY_STARTU } from './teksty.ts';

function Plan({ organizacja, jednostka, plan, wazna_do }: Uprawnienia) {
  const wiersze: [string, string | null][] = [
    [TEKSTY_PLANU.organizacja, organizacja],
    [TEKSTY_PLANU.jednostka, jednostka],
    [TEKSTY_PLANU.plan, plan && TEKSTY_PLANU.plany[plan]],
    [TEKSTY_PLANU.waznyDo, wazna_do && data(wazna_do)],
  ];
  return (
    <dl className="plan">
      {wiersze.map(([nazwa, wartosc]) => wartosc && (
        <div key={nazwa}>
          <dt>{nazwa}</dt>
          <dd>{wartosc}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Pierwszy ekran po zalogowaniu (W-18). Dokument czyta dopiero ekran wyboru. */
export function Start() {
  const { etap } = useSesja();
  return etap.etap === 'dostep' ? <Czynnosci uprawnienia={etap.uprawnienia} /> : null;
}

function Czynnosci({ uprawnienia }: { uprawnienia: Uprawnienia }) {
  const { dane: konto } = useKonto(uprawnienia);
  return (
    <div className="ekran">
      <Naglowek>{TEKSTY_STARTU.tytul}</Naglowek>
      <div className="kafel">
        <a href="#/wybor" aria-describedby="opis-sprawdzenia">{TEKSTY_STARTU.sprawdzDokument}</a>
        <p id="opis-sprawdzenia">{TEKSTY_STARTU.opis}</p>
      </div>
      <p className="podpis">{TEKSTY_STARTU.lokalnie}</p>
      {/* W-08/R6. Bez tych danych start działa dalej, a błąd pokazuje „Moje konto”. */}
      <div role="status">
        {konto?.konto.zmiany.map((z) => <p key={z.lista} className="uwaga">{zmianaListy(z)}</p>)}
      </div>
      <Plan {...uprawnienia} />
    </div>
  );
}
