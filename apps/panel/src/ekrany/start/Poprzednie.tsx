import type { ListaPaneluWersji2, RegulaPunktu, SprawdzenieZHistoriiWersji2 } from '@redacta/kontrakt';
import { czyPokazany } from '@redacta/silnik';
import { opisDecyzji } from '../../decyzje/teksty.ts';
import type { PunktWyniku } from '../../sprawdzenie/wynik.ts';
import { opisStanu, TEKSTY_WYNIKU } from '../wyniki/teksty.ts';

const CHWILA = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Warsaw' });

type Historia = SprawdzenieZHistoriiWersji2;
type PunktZapisu = Pick<PunktWyniku, 'id' | 'nazwa' | 'stan' | 'rodzaj'>;

/** Punkty jednego zapisu. Punkt usunięty z listy od tamtej pory nie ma nazwy, bo serwer jej nie zwraca. */
function punktyZapisu(
  { wyniki, decyzje }: Historia, lista: ListaPaneluWersji2 | undefined,
): PunktZapisu[] {
  const ogolna = lista?.rodzaj === 'ogolna';
  const punkty: (RegulaPunktu & Pick<PunktZapisu, 'rodzaj'>)[] = lista?.reguly?.punkty ?? [];
  const znane = punkty.flatMap(({ id, nazwa, rodzaj }): PunktZapisu[] => {
    const stan = wyniki[id];
    return stan ? [{ id, nazwa, stan, ...(rodzaj && { rodzaj }) }] : [];
  });
  const usuniete = Object.entries(wyniki)
    .filter(([id]) => !punkty.some((p) => p.id === id))
    .map(([id, stan]): PunktZapisu => ({
      id, nazwa: 'Punkt spoza obecnej wersji listy', stan,
      // Zapis przeglądu ma stan `brak` tylko przy informacji, a decyzję tylko przy punkcie, który był na ekranie.
      ...(ogolna && { rodzaj: stan === 'brak' || !decyzje[id] ? 'informacja' : 'sygnal' }),
    }));
  // Znaleziona informacja jest w zapisie, ale nie było jej na ekranie wyniku (W-18 Z7).
  return [...znane, ...usuniete].filter(({ stan, rodzaj }) => !rodzaj || czyPokazany({ rodzaj, stan }));
}

function Zapis({ zapis, lista }: { zapis: Historia; lista: ListaPaneluWersji2 | undefined }) {
  const { wersja, decyzje } = zapis;
  const punkty = punktyZapisu(zapis, lista);
  return (
    <>
      <p>{lista ? `Lista „${lista.nazwa}”, wersja ${wersja}.` : `Wersja listy ${wersja}.`}</p>
      {punkty.length === 0 && <p>{TEKSTY_WYNIKU.nicNieWskazal} {TEKSTY_WYNIKU.nieZnaczy}</p>}
      <ul className="poprzednie">
        {punkty.map(({ id, nazwa, ...punkt }) => (
          <li key={id}>
            <span className="nazwa">{nazwa}</span> {opisStanu(punkt)}. {decyzje[id] ? `${opisDecyzji(decyzje[id])}.` : 'Bez decyzji.'}
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * Zapisane sprawdzenie tego samego dokumentu: data, statusy i decyzje z każdej listy (W-08/K4, R5, W-18/K6). Cytatów
 * serwer nie ma, a nazwy punktów pochodzą z obecnych list.
 */
export function Poprzednie({ zapisy, listy }: { zapisy: Historia[]; listy: ListaPaneluWersji2[] }) {
  const czesci = zapisy.map((zapis) => ({ zapis, lista: listy.find((l) => l.id === zapis.lista) }));
  // Lista szczegółowa jest pierwsza, tak jak w wyniku (W-18 Z4).
  czesci.sort((a, b) => Number(a.lista?.rodzaj === 'ogolna') - Number(b.lista?.rodzaj === 'ogolna'));
  return (
    <section className="ramka" aria-labelledby="poprzednie">
      <h2 id="poprzednie">Poprzednie sprawdzenie tego dokumentu</h2>
      <p>{CHWILA.format(new Date(zapisy[0]!.kiedy))}.</p>
      {czesci.map(({ zapis, lista }) => <Zapis key={zapis.id} zapis={zapis} lista={lista} />)}
    </section>
  );
}
