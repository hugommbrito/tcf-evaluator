-- POC-12 — origem do registro derivada do token (mcp × manual_import). Dados sintéticos.

begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'poc-a@example.test');

set local role authenticated;

-- Sessão comum (portal): sem client_id no token.
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}',
  true
);
select lives_ok(
  $$ select * from public.save_test_assessment('00000000-0000-4000-8000-000000000101', 1::smallint, 10::smallint) $$,
  'portal grava pela RPC'
);
select is(
  (select source from public.poc_assessments where request_id = '00000000-0000-4000-8000-000000000101'),
  'manual_import',
  'sessão comum → manual_import'
);

-- Token de cliente OAuth (ChatGPT/MCP): traz client_id.
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated","client_id":"c1"}',
  true
);
select lives_ok(
  $$ select * from public.save_test_assessment('00000000-0000-4000-8000-000000000102', 2::smallint, 12::smallint) $$,
  'cliente OAuth grava pela RPC'
);
select is(
  (select source from public.poc_assessments where request_id = '00000000-0000-4000-8000-000000000102'),
  'mcp',
  'token com client_id → mcp'
);

-- O cliente não escolhe a origem.
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}',
  true
);
select throws_ok(
  $$ insert into public.poc_assessments (request_id, task, score, source)
     values (gen_random_uuid(), 1, 10, 'mcp') $$,
  '42501', null,
  'sessão comum não consegue se passar por mcp'
);

select * from finish();
rollback;
