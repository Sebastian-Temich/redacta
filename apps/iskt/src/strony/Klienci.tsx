import type { OrganizacjaNaLiscie } from '@redacta/kontrakt';
import { Link } from 'react-router';
import { Ladowanie, Stan, Tabela, useDane } from '../komponenty.tsx';
import { data, liczba, TYPY } from '../komunikaty.ts';

export function Klienci() {
  const { dane, blad, odswiez } = useDane<OrganizacjaNaLiscie[]>('/api/admin/organizacje');
  return (
    <>
      <div className="naglowek">
        <h1>Klienci i licencje</h1>
        <Link className="przycisk" to="/klienci/nowa">Dodaj organizację</Link>
      </div>
      {!dane ? (
        <Ladowanie blad={blad} ponow={() => void odswiez()} />
      ) : dane.length === 0 ? (
        <p>Nie ma jeszcze klientów. Dodaj pierwszą organizację.</p>
      ) : (
        <Tabela opis="Klienci" naglowki={['Klient', 'Typ', 'Licencja', 'Ważna do', 'Status']}>
          {dane.map((o) => (
            <tr key={o.id}>
              <th scope="row"><Link to={`/klienci/${o.id}`}>{o.nazwa}</Link></th>
              <td>{TYPY[o.typ]}</td>
              <td>
                {liczba(o.jednostki, 'jednostka', 'jednostki', 'jednostek')},{' '}
                {liczba(o.stanowiska, 'stanowisko', 'stanowiska', 'stanowisk')}
              </td>
              <td>{data(o.wazna_do)}</td>
              <td><Stan stan={o.stan} /></td>
            </tr>
          ))}
        </Tabela>
      )}
    </>
  );
}
