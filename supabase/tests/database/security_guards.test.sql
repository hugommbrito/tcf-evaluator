-- Guardas de privilégio e de schema (ADR-18, ADR-19; N-21 da PoC). Valem para TODO objeto dos
-- schemas app, api e public, inclusive os que ainda vão existir. Rodam no local, no CI e no remoto.
-- Privilégios lidos com acldefault quando a ACL é nula: ACL nula em função significa EXECUTE para
-- PUBLIC, que has_*_privilege e information_schema escondem.

begin;
create extension if not exists pgtap with schema extensions;

select plan(17);

-- 1. Schemas da fundação ------------------------------------------------------------------------
select has_schema('app', 'schema app existe');
select has_schema('api', 'schema api existe');
select ok(not has_schema_privilege('anon', 'app', 'usage'), 'anon sem USAGE no schema app');
select ok(not has_schema_privilege('anon', 'api', 'usage'), 'anon sem USAGE no schema api');
select ok(has_schema_privilege('authenticated', 'api', 'usage'), 'authenticated com USAGE no schema api');
select ok(has_schema_privilege('authenticated', 'app', 'usage'),
  'authenticated com USAGE no schema app (funções SECURITY INVOKER de api acessam app)');

select is_empty(
  $$ select c.oid::regclass::text from pg_class c
     where c.relnamespace = 'api'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f') $$,
  'schema api só tem funções: nenhuma tabela, view ou sequência'
);

select is_empty(
  $$ select c.oid::regclass::text from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f') $$,
  'schema public sem tabelas, views ou sequências (dados ficam em app)'
);

-- 2. Objetos existentes ---------------------------------------------------------------------------
select is_empty(
  $$ select c.oid::regclass::text || ' → ' || case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end
            || ':' || a.privilege_type
     from pg_class c
     cross join lateral aclexplode(coalesce(c.relacl,
       acldefault(case when c.relkind = 'S' then 's' else 'r' end::"char", c.relowner))) a
     where c.relnamespace in ('app'::regnamespace, 'api'::regnamespace, 'public'::regnamespace)
       and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f')
       and a.grantee in (0, 'anon'::regrole) $$,
  'PUBLIC e anon sem nenhum privilégio em tabelas, views e sequências de app, api e public'
);

select is_empty(
  $$ select p.oid::regprocedure::text || ' → ' || case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end
     from pg_proc p
     cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where p.pronamespace in ('app'::regnamespace, 'api'::regnamespace, 'public'::regnamespace)
       and a.grantee in (0, 'anon'::regrole) $$,
  'PUBLIC e anon não executam nenhuma função de app, api e public'
);

select is_empty(
  $$ select c.oid::regclass::text || ':' || a.privilege_type
     from pg_class c
     cross join lateral aclexplode(coalesce(c.relacl,
       acldefault(case when c.relkind = 'S' then 's' else 'r' end::"char", c.relowner))) a
     where c.relnamespace in ('app'::regnamespace, 'api'::regnamespace, 'public'::regnamespace)
       and a.grantee = 'authenticated'::regrole
       and a.privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN') $$,
  'authenticated sem TRUNCATE, REFERENCES, TRIGGER ou MAINTAIN em app, api e public'
);

select is_empty(
  $$ select c.oid::regclass::text from pg_class c
     where c.relnamespace in ('app'::regnamespace, 'api'::regnamespace, 'public'::regnamespace)
       and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'toda tabela de app, api e public tem RLS habilitada'
);

select is_empty(
  $$ select p.oid::regprocedure::text from pg_proc p
     where p.pronamespace in ('app'::regnamespace, 'api'::regnamespace)
       and not exists (select 1 from unnest(p.proconfig) as c(setting) where c.setting like 'search_path=%') $$,
  'toda função de app e api tem search_path fixo'
);

-- SECURITY DEFINER é exceção (ARCHITECTURE §8.1): lista fechada, revisada no BE-11. Uma função
-- nova com privilégio do dono precisa entrar aqui de propósito, com checagem explícita do principal.
select is(
  (select array_agg(p.oid::regprocedure::text order by p.oid::regprocedure::text) from pg_proc p
   where p.pronamespace in ('app'::regnamespace, 'api'::regnamespace) and p.prosecdef),
  array['api.delete_account(text)', 'app.log_deletion(text,uuid)'],
  'só duas funções SECURITY DEFINER, ambas revisadas (exclusão da conta e log de exclusões)'
);
select is_empty(
  $$ select p.oid::regprocedure::text from pg_proc p
     where p.pronamespace in ('app'::regnamespace, 'api'::regnamespace)
       and p.prosrc ~* '(set\s+(local\s+)?role|set\s+session\s+authorization|reset\s+role)' $$,
  'nenhuma função de app ou api troca de papel (SET ROLE / SESSION AUTHORIZATION)'
);

-- 3. Objetos novos (privilégios padrão, ADR-18) -----------------------------------------------------
-- Objetos de prova criados pelo papel que roda as migrations; o rollback no fim os descarta.
create table app.guard_probe (id int primary key);
create sequence app.guard_probe_seq;
create table public.guard_probe (id int primary key);
create sequence public.guard_probe_seq;
create function app.guard_probe_fn() returns int language sql set search_path = '' as 'select 1';
create function api.guard_probe_fn() returns int language sql set search_path = '' as 'select 1';
create function public.guard_probe_fn() returns int language sql set search_path = '' as 'select 1';

select is_empty(
  $$ select c.oid::regclass::text || ' → ' || case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end
            || ':' || a.privilege_type
     from pg_class c
     cross join lateral aclexplode(coalesce(c.relacl,
       acldefault(case when c.relkind = 'S' then 's' else 'r' end::"char", c.relowner))) a
     where c.relname in ('guard_probe', 'guard_probe_seq')
       and a.grantee in (0, 'anon'::regrole, 'authenticated'::regrole) $$,
  'tabela e sequência novas (app, public) nascem sem privilégio para PUBLIC, anon e authenticated'
);

select is_empty(
  $$ select p.oid::regprocedure::text || ' → ' || case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end
     from pg_proc p
     cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where p.proname = 'guard_probe_fn'
       and a.grantee in (0, 'anon'::regrole, 'authenticated'::regrole) $$,
  'função nova (app, api, public) nasce sem EXECUTE para PUBLIC, anon e authenticated'
);

select * from finish();
rollback;
