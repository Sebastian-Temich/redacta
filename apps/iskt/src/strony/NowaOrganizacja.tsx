import { Link, useNavigate } from 'react-router';
import { zadanie } from '../api.ts';
import { useZapis } from '../komponenty.tsx';
import { FormularzOrganizacji } from './FormularzOrganizacji.tsx';

export function NowaOrganizacja() {
  const zapis = useZapis();
  const przejdz = useNavigate();
  return (
    <>
      <p><Link to="/klienci">Klienci i licencje</Link></p>
      <h1>Nowa organizacja</h1>
      <FormularzOrganizacji
        zapis={zapis}
        zapisz={(dane) =>
          void zapis.zapisz(async () => {
            const { id } = await zadanie<{ id: string }>('POST', '/api/admin/organizacje', dane);
            // Nowa organizacja jest szkicem; strona klienta pokazuje, czego brakuje.
            await przejdz(`/klienci/${id}`, { state: { nowa: true }, replace: true });
            return undefined;
          })
        }
      />
    </>
  );
}
