import { Button } from '@fluentui/react-components';
import { useRef } from 'react';
import { Akcje, Alert, Naglowek, Powrot, Przycisk, trescBledu, useCzynnosc } from '../../komponenty.tsx';
import { useSesja } from '../../sesja/kontekst.ts';
import type { Etap } from '../../sesja/sesja.ts';
import { useSprawdzenie } from '../../sprawdzenie/kontekst.tsx';
import { data, wykorzystano } from '../../teksty.ts';
import { Napisz } from '../dostep/Ekrany.tsx';
import { daneZ, sprawdzeniaW, STATUSY, TEKSTY_KONTA, wiadomosc, zmianaListy } from './teksty.ts';
import { useKonto } from './useKonto.ts';

/** „Moje konto”: licencja, liczba sprawdzeń jednostki i zmiany w listach (W-13). */
export function Konto() {
  const { etap } = useSesja();
  return etap.etap === 'dostep' ? <MojeKonto {...etap} /> : null;
}

function MojeKonto({ email, uprawnienia, demo, zPamieci }:Extract<Etap, { etap: 'dostep' }>) {
  const { sesja } = useSesja();
  const { biezace } = useSprawdzenie();
  const { dane, blad, pobierz } = useKonto(uprawnienia);
  const ponowienie = useCzynnosc();
  const wylogowanie = useCzynnosc();
  const ekran = useRef<HTMLDivElement>(null);
  // Do czasu odpowiedzi widać to, co panel już wie ze sprawdzenia dostępu.
  const { organizacja, jednostka, stan, wazna_do } = dane?.konto.dostep ?? uprawnienia;
  const W = TEKSTY_KONTA.wiersze;
  // Licznik demo pochodzi z ostatniego startu, więc nie czeka na dane konta.
  const wiersze: [string, string | number | null | undefined][] = demo ? [
    [W.status, TEKSTY_KONTA.demo],
    [W.sprawdzenia, wykorzystano(demo)],
  ] : [
    [W.organizacja, organizacja],
    [W.jednostka, jednostka],
    [W.status, STATUSY[stan]],
    [W.waznaDo, wazna_do && data(wazna_do)],
    ...(dane ? [[sprawdzeniaW(dane.konto.miesiac), dane.konto.sprawdzenia] as [string, number]] : []),
  ];

  const ponow = () =>
    void ponowienie.wykonaj(async () => {
      await pobierz();
      // Po udanej próbie przycisk znika, więc fokus wraca na nagłówek.
      setTimeout(() => {
        if (document.activeElement === document.body) ekran.current?.querySelector('h1')?.focus();
      });
    });
  const wyloguj = () =>
    void wylogowanie.wykonaj(async () => {
      await sesja.wyloguj();
      // Następna osoba zaczyna od startu, a nie od konta.
      window.location.hash = '/';
    });

  return (
    <div className="ekran" ref={ekran}>
      {biezace ? <Powrot href="#/wyniki" cel="Wszystkie wyniki" /> : <Powrot href="#/" cel="Start" />}
      <Naglowek>{TEKSTY_KONTA.tytul}</Naglowek>
      <p>
        {TEKSTY_KONTA.zalogowano} <strong>{email}</strong>
      </p>
      <p role="status">
        {dane ? dane.zPamieci !== undefined && daneZ(dane.zPamieci) : !blad && TEKSTY_KONTA.wTrakcie}
      </p>
      <Alert>{blad && TEKSTY_KONTA.blad}</Alert>
      {/* Bez połączenia ten sam przycisk jest już w pasku nad ekranem. */}
      {blad && !zPamieci && (
        <Przycisk trwa={ponowienie.trwa} wTrakcie={TEKSTY_KONTA.wTrakcie} onClick={ponow}>
          {TEKSTY_KONTA.ponow}
        </Przycisk>
      )}
      <dl className="plan">
        {wiersze.map(([nazwa, wartosc]) => wartosc !== null && wartosc !== undefined && (
          <div key={nazwa}>
            <dt>{nazwa}</dt>
            <dd>{wartosc}</dd>
          </div>
        ))}
      </dl>
      {dane && (
        <section className="ramka" aria-labelledby="zmiany-list">
          <h2 id="zmiany-list">{TEKSTY_KONTA.zmiany}</h2>
          {dane.konto.zmiany.length === 0 && <p>{TEKSTY_KONTA.bezZmian}</p>}
          {dane.konto.zmiany.map((z) => <p key={z.lista}>{zmianaListy(z)}</p>)}
        </section>
      )}
      <section aria-labelledby="zmiana-licencji">
        <h2 id="zmiana-licencji">{demo ? TEKSTY_KONTA.poDemo : TEKSTY_KONTA.licencja}</h2>
        <p>{demo ? TEKSTY_KONTA.poDemoOpis : TEKSTY_KONTA.licencjaOpis}</p>
      </section>
      <p id="haslo-opis" className="podpis">{TEKSTY_KONTA.hasloOpis}</p>
      <Akcje>
        <Alert>{wylogowanie.blad === undefined ? null : trescBledu(wylogowanie.blad)}</Alert>
        {!demo && <Napisz {...wiadomosc(organizacja, jednostka, email)}>{TEKSTY_KONTA.napisz}</Napisz>}
        <div className="rzad">
          <Button as="a" href="/haslo" target="_blank" rel="noopener noreferrer" aria-describedby="haslo-opis">
            {TEKSTY_KONTA.haslo}
          </Button>
          <Przycisk
            appearance="subtle" className="tekstowy"
            trwa={wylogowanie.trwa} wTrakcie={TEKSTY_KONTA.wylogowujemy} onClick={wyloguj}
          >
            {TEKSTY_KONTA.wyloguj}
          </Przycisk>
        </div>
      </Akcje>
    </div>
  );
}
