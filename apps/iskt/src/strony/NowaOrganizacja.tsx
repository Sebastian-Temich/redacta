import { Link, useNavigate } from 'react-router';
import { zadanie } from '../api.ts';
import { useZapis } from '../komponenty.tsx';
import { CO_DALEJ, WSZYSCY_KLIENCI } from '../komunikaty.ts';
import { FormularzOrganizacji } from './FormularzOrganizacji.tsx';

export function NowaOrganizacja() {
  const zapis = useZapis();
  const przejdz = useNavigate();
  return (
    <>
      <p><Link to="/klienci">{WSZYSCY_KLIENCI}</Link></p>
      <h1>Nowa organizacja</h1>
      <div className="kolumny">
        <FormularzOrganizacji
          zapis={zapis}
          anuluj="/klienci"
          zapisz={(dane) =>
            void zapis.zapisz(async () => {
              const { id } = await zadanie<{ id: string }>('POST', '/api/admin/organizacje', dane);
              // Nowa organizacja jest szkicem; strona klienta pokazuje, czego brakuje.
              await przejdz(`/klienci/${id}`, { state: { nowa: true }, replace: true });
              return undefined;
            })
          }
        />
        <section className="ramka" aria-labelledby="co-dalej">
          <h2 id="co-dalej">{CO_DALEJ.tytul}</h2>
          <ol className="kroki">
            {CO_DALEJ.kroki.map((krok) => <li key={krok}>{krok}</li>)}
          </ol>
        </section>
      </div>
    </>
  );
}
