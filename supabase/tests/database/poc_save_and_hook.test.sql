-- POC-05 — testes pgTAP da gravação idempotente (save_test_assessment) e do hook de token (C-1).
-- Dados 100% sintéticos. Tudo numa transação desfeita ao final.

begin;
create extension if not exists pgtap with schema extensions;

select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'poc-a@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'poc-b@example.test');

-- Privilégios ---------------------------------------------------------------------
select ok(
  has_function_privilege('authenticated', 'public.save_test_assessment(uuid, smallint, smallint)', 'execute'),
  'authenticated executa save_test_assessment'
);
select ok(
  not has_function_privilege('anon', 'public.save_test_assessment(uuid, smallint, smallint)', 'execute'),
  'anon não executa save_test_assessment'
);
select ok(
  has_function_privilege('supabase_auth_admin', 'public.custom_access_token_hook(jsonb)', 'execute'),
  'Auth executa o hook'
);
select ok(
  not has_function_privilege('authenticated', 'public.custom_access_token_hook(jsonb)', 'execute'),
  'usuário comum não executa o hook'
);

-- Gravação idempotente (usuário A) -------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

select is(
  (select status from public.save_test_assessment('00000000-0000-4000-8000-000000000001', 2::smallint, 13::smallint)),
  'saved',
  'primeira gravação: saved'
);
select results_eq(
  $$ select id, status from public.save_test_assessment('00000000-0000-4000-8000-000000000001', 2::smallint, 13::smallint) $$,
  $$ select id, 'already_saved'::text from public.poc_assessments
     where request_id = '00000000-0000-4000-8000-000000000001' $$,
  'mesmo request_id e payload: mesmo id com already_saved'
);
select throws_ok(
  $$ select * from public.save_test_assessment('00000000-0000-4000-8000-000000000001', 2::smallint, 14::smallint) $$,
  'PT409', 'IDEMPOTENCY_CONFLICT',
  'mesmo request_id com payload diferente: IDEMPOTENCY_CONFLICT'
);
select is(
  (select count(*)::int from public.poc_assessments),
  1,
  'retentativas não duplicam'
);
select throws_ok(
  $$ select * from public.save_test_assessment(gen_random_uuid(), 4::smallint, 10::smallint) $$,
  '23514', null,
  'restrições da tabela continuam valendo pela função'
);

-- Usuário B --------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
select is(
  (select status from public.save_test_assessment('00000000-0000-4000-8000-000000000001', 3::smallint, 9::smallint)),
  'saved',
  'B usa o mesmo request_id de A sem conflito (chave por titular)'
);
select is((select count(*)::int from public.poc_assessments), 1, 'B continua vendo só o próprio registro');

-- Sem titular ----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok(
  $$ select * from public.save_test_assessment(gen_random_uuid(), 1::smallint, 10::smallint) $$,
  'PT401', 'UNAUTHENTICATED',
  'sem sub no token: UNAUTHENTICATED'
);

reset role;

-- Hook de token (C-1) --------------------------------------------------------------------
select is(
  public.custom_access_token_hook(
    '{"claims":{"iss":"https://exemplo.supabase.co/auth/v1","aud":"authenticated","client_id":"c1","sub":"s"}}'::jsonb
  ) -> 'claims' -> 'aud',
  '["authenticated","https://exemplo.supabase.co/functions/v1/mcp"]'::jsonb,
  'token do servidor OAuth ganha a URL do MCP no aud'
);
select is(
  public.custom_access_token_hook(
    '{"claims":{"iss":"https://exemplo.supabase.co/auth/v1","aud":"authenticated","sub":"s"}}'::jsonb
  ) -> 'claims' -> 'aud',
  '"authenticated"'::jsonb,
  'sessão comum (sem client_id) não ganha a audiência do MCP'
);
select is(
  public.custom_access_token_hook(
    '{"claims":{"iss":"https://exemplo.supabase.co/auth/v1","aud":["authenticated","https://exemplo.supabase.co/functions/v1/mcp"],"client_id":"c1"}}'::jsonb
  ) -> 'claims' -> 'aud',
  '["authenticated","https://exemplo.supabase.co/functions/v1/mcp"]'::jsonb,
  'aud já com o MCP não é duplicado'
);
select is(
  public.custom_access_token_hook(
    '{"claims":{"iss":"https://outro.exemplo/oauth","aud":"authenticated","client_id":"c1"}}'::jsonb
  ) -> 'claims' -> 'aud',
  '"authenticated"'::jsonb,
  'emissor fora do padrão Supabase: aud intocado'
);
select is(
  (public.custom_access_token_hook(
    '{"claims":{"iss":"https://exemplo.supabase.co/auth/v1","aud":"authenticated","client_id":"c1","sub":"s","role":"authenticated","email":"x@example.test"}}'::jsonb
  ) -> 'claims') - 'aud',
  '{"iss":"https://exemplo.supabase.co/auth/v1","client_id":"c1","sub":"s","role":"authenticated","email":"x@example.test"}'::jsonb,
  'demais claims preservadas'
);

select * from finish();
rollback;
