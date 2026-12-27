import type { ListaPanelu, SprawdzenieZHistorii } from '@redacta/kontrakt';
import { opisDecyzji } from '../../decyzje/teksty.ts';
import { STANY } from '../wyniki/teksty.ts';

const CHWILA = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Warsaw' });

/**
 * Zapisane sprawdzenie tego samego dokumentu: data, statusy i decyzje (W-08/K4, R5). Cytatów serwer nie ma, a nazwy
 * punktów pochodzą z obecnej listy, dlatego punkt usunięty z niej od tamtej pory nie ma nazwy.
 */
export function Poprzednie({ sprawdzenie, listy }: { sprawdzenie: SprawdzenieZHistorii; listy: ListaPanelu[] }) {
  const { kiedy, wersja, wyniki, decyzje } = sprawdzenie;
  const lista = listy.find((l) => l.id === sprawdzenie.lista);
  const punkty = lista?.reguly?.punkty ?? [];
  const znane = punkty.filter((p) => wyniki[p.id]);
  const usuniete = Object.keys(wyniki).filter((id) => !punkty.some((p) => p.id === id));
  return (
    <section className="ramka" aria-labelledby="poprzednie">
      <h2 id="poprzednie">Poprzednie sprawdzenie tego dokumentu</h2>
      <p>
        {CHWILA.format(new Date(kiedy))}. {lista ? `Lista „${lista.nazwa}”, wersja ${wersja}.` : `Wersja listy ${wersja}.`}
      </p>
      <ul className="poprzednie">
        {[...znane, ...usuniete.map((id) => ({ id, nazwa: 'Punkt spoza obecnej wersji listy' }))].map(({ id, nazwa }) => (
          <li key={id}>
            <span className="nazwa">{nazwa}</span> {STANY[wyniki[id]!]}. {decyzje[id] ? `${opisDecyzji(decyzje[id])}.` : 'Bez decyzji.'}
          </li>
        ))}
      </ul>
    </section>
  );
}
