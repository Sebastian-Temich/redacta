-- Każda tabela w schemacie public ma RLS (ADR-003). Test obejmuje też tabele z przyszłych migracji.
begin;
select plan(1);

select is_empty(
  $$
    select c.relname
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and not c.relrowsecurity
  $$,
  'kazda tabela w schemacie public ma RLS'
);

select * from finish();
rollback;
