-- POC-03 — testes de banco (pgTAP) da tabela mínima da PoC.
-- Dados 100% sintéticos (NFR-04). Tudo roda numa transação desfeita ao final.
-- Rodar: corepack pnpm exec supabase test db   (exige `supabase start`)

begin;
create extension if not exists pgtap with schema extensions;

select plan(25);

-- Usuários sintéticos A e B -------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'poc-a@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'poc-b@example.test');

-- Estrutura e privilégios ---------------------------------------------------
select has_table('public', 'poc_assessments', 'tabela existe');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.poc_assessments'::regclass),
  'RLS habilitada'
);
select policies_are(
  'public', 'poc_assessments',
  array['poc_assessments_select_own', 'poc_assessments_insert_own'],
  'só existem políticas de leitura e inserção do próprio titular'
);
select ok(not has_table_privilege('anon', 'public.poc_assessments', 'select'), 'anon não tem SELECT');
select ok(not has_table_privilege('anon', 'public.poc_assessments', 'insert'), 'anon não tem INSERT');
select ok(not has_table_privilege('authenticated', 'public.poc_assessments', 'update'), 'sem UPDATE para authenticated');
select ok(not has_table_privilege('authenticated', 'public.poc_assessments', 'delete'), 'sem DELETE para authenticated');
select ok(
  not has_column_privilege('authenticated', 'public.poc_assessments', 'user_id', 'insert'),
  'cliente não pode informar user_id'
);

-- Usuário A -----------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}',
  true
);

select lives_ok(
  $$ insert into public.poc_assessments (request_id, task, score)
     values ('00000000-0000-4000-8000-000000000001', 2, 13) $$,
  'A grava Tâche 2 com 13/20'
);
select results_eq(
  $$ select user_id, task, score from public.poc_assessments $$,
  $$ values ('00000000-0000-4000-8000-00000000000a'::uuid, 2::smallint, 13::smallint) $$,
  'A vê a própria linha, com o titular vindo do token'
);
select throws_ok(
  $$ insert into public.poc_assessments (request_id, task, score)
     values ('00000000-0000-4000-8000-000000000001', 2, 13) $$,
  '23505', null,
  'mesmo request_id do mesmo titular é rejeitado (unique)'
);
select throws_ok(
  $$ insert into public.poc_assessments (request_id, task, score) values (gen_random_uuid(), 4, 10) $$,
  '23514', null, 'tarefa fora de 1–3 é rejeitada'
);
select throws_ok(
  $$ insert into public.poc_assessments (request_id, task, score) values (gen_random_uuid(), 1, 21) $$,
  '23514', null, 'nota acima de 20 é rejeitada'
);
select throws_ok(
  $$ insert into public.poc_assessments (request_id, task, score) values (gen_random_uuid(), 1, -1) $$,
  '23514', null, 'nota negativa é rejeitada'
);
select throws_ok(
  $$ insert into public.poc_assessments (user_id, request_id, task, score)
     values ('00000000-0000-4000-8000-00000000000b', gen_random_uuid(), 1, 10) $$,
  '42501', null, 'A não grava em nome de B (sem privilégio na coluna user_id)'
);
select throws_ok(
  $$ insert into public.poc_assessments (request_id, task, score, created_at)
     values (gen_random_uuid(), 1, 10, '2000-01-01T00:00:00Z') $$,
  '42501', null, 'cliente não define created_at'
);
select throws_ok(
  $$ update public.poc_assessments set score = 20 $$,
  '42501', null, 'registro imutável: UPDATE negado'
);
select throws_ok(
  $$ delete from public.poc_assessments $$,
  '42501', null, 'DELETE negado'
);

-- Usuário B -----------------------------------------------------------------
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}',
  true
);

select is_empty(
  $$ select * from public.poc_assessments $$,
  'B não vê nenhum dado de A'
);
select is_empty(
  $$ select * from public.poc_assessments where user_id = '00000000-0000-4000-8000-00000000000a' $$,
  'B não acha A nem filtrando pelo titular'
);
select lives_ok(
  $$ insert into public.poc_assessments (request_id, task, score)
     values ('00000000-0000-4000-8000-000000000001', 3, 9) $$,
  'o mesmo request_id é permitido para outro titular'
);
select results_eq(
  $$ select user_id, task, score from public.poc_assessments $$,
  $$ values ('00000000-0000-4000-8000-00000000000b'::uuid, 3::smallint, 9::smallint) $$,
  'B vê só a própria linha'
);

-- Token sem titular -----------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok(
  $$ insert into public.poc_assessments (request_id, task, score) values (gen_random_uuid(), 1, 10) $$,
  '42501', null, 'sem sub no token não grava'
);

-- Anônimo -------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok(
  $$ select * from public.poc_assessments $$,
  '42501', null, 'anon não lê'
);
select throws_ok(
  $$ insert into public.poc_assessments (request_id, task, score) values (gen_random_uuid(), 1, 10) $$,
  '42501', null, 'anon não grava'
);

select * from finish();
rollback;
