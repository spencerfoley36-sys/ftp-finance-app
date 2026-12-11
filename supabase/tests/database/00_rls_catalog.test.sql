-- Catalog meta-tests (THREAT_MODEL T-02): these fail when a new table or view is added without the
-- required protections, so no one has to remember to write a test for it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select is(
  (select coalesce(array_agg(c.relname order by c.relname), '{}')
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  '{}'::name[],
  'every table in public has row-level security enabled'
);

select is(
  (select coalesce(array_agg(c.relname order by c.relname), '{}')
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname)),
  '{}'::name[],
  'every table in public has at least one policy'
);

select is(
  (select coalesce(array_agg(distinct table_name::text order by table_name::text), '{}')
     from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'PUBLIC')),
  '{}'::text[],
  'nothing in public is granted to anon or PUBLIC'
);

select is(
  (select coalesce(array_agg(c.relname order by c.relname), '{}')
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v'
      and not coalesce(c.reloptions @> array['security_invoker=true'], false)),
  '{}'::name[],
  'every view in public runs with the caller''s permissions (security_invoker)'
);

select is(
  (select coalesce(array_agg(p.proname order by p.proname), '{}')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef),
  '{}'::name[],
  'no SECURITY DEFINER functions in the exposed public schema'
);

select is(
  (select coalesce(array_agg(p.proname order by p.proname), '{}')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and p.prosecdef
      and not coalesce(p.proconfig @> array['search_path=""'], false)),
  '{}'::name[],
  'every SECURITY DEFINER function pins an empty search_path'
);

select is(
  (select coalesce(array_agg(tablename::text order by tablename::text), '{}')
     from pg_policies
    where schemaname = 'public'
      and (qual is not null and qual not like '%can_access%'
           or with_check is not null and with_check not like '%can_access%')),
  '{}'::text[],
  'every policy goes through private.can_access()'
);

select * from finish();
rollback;
