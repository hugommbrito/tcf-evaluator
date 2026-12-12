-- Guardas genéricas de privilégio (N-21). Valem para TODO objeto do schema public, inclusive os
-- que ainda vão existir: no projeto hospedado, os privilégios padrão dão ALL em tabelas e funções
-- novas para anon e authenticated, então cada migration precisa revogar explicitamente.

begin;
create extension if not exists pgtap with schema extensions;

select plan(4);

select is_empty(
  $$ select table_name || ':' || privilege_type
     from information_schema.role_table_grants
     where table_schema = 'public' and grantee in ('anon', 'PUBLIC') $$,
  'anon e PUBLIC sem nenhum privilégio em tabelas e views do public'
);

select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') $$,
  'anon não executa nenhuma função do public'
);

select is_empty(
  $$ select c.relname
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'toda tabela do public tem RLS habilitada'
);

select is_empty(
  $$ select table_name || ':' || privilege_type
     from information_schema.role_table_grants
     where table_schema = 'public' and grantee = 'authenticated'
       and privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER', 'UPDATE', 'DELETE') $$,
  'authenticated sem TRUNCATE, REFERENCES, TRIGGER, UPDATE ou DELETE em tabelas do public'
);

select * from finish();
rollback;
