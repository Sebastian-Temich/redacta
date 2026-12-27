import { expect, it } from 'vitest';
import { adresBazy } from './baza.ts';

it('lokalna nazwa kontenera bazy zmienia się na alias bez podkreśleń', () => {
  expect(adresBazy('postgresql://postgres:postgres@supabase_db_redacta:5432/postgres')).toBe(
    'postgresql://postgres:postgres@db:5432/postgres',
  );
});

it.each(['postgresql://postgres:haslo@db.projekt.supabase.co:5432/postgres', 'postgresql://postgres:postgres@127.0.0.1:55622/postgres'])(
  'inny adres zostaje bez zmian: %s',
  (adres) => expect(adresBazy(adres)).toBe(adres),
);
