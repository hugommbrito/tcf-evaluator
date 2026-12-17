-- BE-05 — hook de audiência (ADR-14), perfil e consentimentos pelas funções do schema api.
-- Dados 100% sintéticos; transação desfeita no fim.

begin;
create extension if not exists pgtap with schema extensions;

select plan(30);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'be05-a@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'be05-b@example.test');

-- Hook de audiência ---------------------------------------------------------------------------------------
select is(
  app.custom_access_token_hook('{"claims":{"iss":"https://exemplo.supabase.co/auth/v1","aud":"authenticated","client_id":"c"}}')
    -> 'claims' -> 'aud',
  '["authenticated", "https://exemplo.supabase.co/functions/v1/mcp"]'::jsonb,
  'token de cliente OAuth ganha a audiência do MCP, derivada do emissor'
);
select is(
  app.custom_access_token_hook('{"claims":{"iss":"https://exemplo.supabase.co/auth/v1","aud":"authenticated"}}')
    -> 'claims' -> 'aud',
  '"authenticated"'::jsonb,
  'sessão comum (sem client_id) não ganha a audiência do MCP'
);
select is(
  app.custom_access_token_hook('{"claims":{"iss":"https://exemplo.supabase.co/auth/v1","aud":["authenticated","https://exemplo.supabase.co/functions/v1/mcp"],"client_id":"c"}}')
    -> 'claims' -> 'aud',
  '["authenticated", "https://exemplo.supabase.co/functions/v1/mcp"]'::jsonb,
  'audiência não é duplicada'
);
select is(
  app.custom_access_token_hook('{"claims":{"iss":"https://outro.exemplo/oauth","aud":"authenticated","client_id":"c"}}')
    -> 'claims' -> 'aud',
  '"authenticated"'::jsonb,
  'emissor fora do padrão do Supabase não ganha audiência'
);
select is(
  (app.custom_access_token_hook('{"claims":{"iss":"https://exemplo.supabase.co/auth/v1","aud":"authenticated","client_id":"c","sub":"x","role":"authenticated"}}')
    -> 'claims') - 'aud',
  '{"iss":"https://exemplo.supabase.co/auth/v1","client_id":"c","sub":"x","role":"authenticated"}'::jsonb,
  'o hook só mexe no aud'
);
select ok(has_function_privilege('supabase_auth_admin', 'app.custom_access_token_hook(jsonb)', 'execute'),
  'o Auth executa o hook');
select ok(not has_function_privilege('authenticated', 'app.custom_access_token_hook(jsonb)', 'execute'),
  'authenticated não executa o hook');
select ok(not has_function_privilege('anon', 'api.get_profile()', 'execute'), 'anon não lê perfil');

-- Sessão própria de A ------------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

select is(
  api.get_profile(),
  '{"profile":{"locale":"pt-BR","target_nclc":null,"exam_date":null,"updated_at":null},
    "consents":[{"purpose":"storage","granted":false,"policy_version":null,"recorded_at":null},
                {"purpose":"analytics","granted":false,"policy_version":null,"recorded_at":null}]}'::jsonb,
  'perfil novo: sem meta (não presume NCLC 7), sem data, nada consentido'
);
select is(
  api.update_profile('{"target_nclc": 8, "exam_date": "2027-03-15"}') -> 'profile' ->> 'target_nclc',
  '8', 'meta NCLC gravada'
);
select is(api.get_profile() -> 'profile' ->> 'exam_date', '2027-03-15', 'data da prova gravada');
select is(
  api.update_profile('{"exam_date": null}') -> 'profile' -> 'exam_date', 'null'::jsonb,
  'null remove a data e mantém a meta'
);
select is(api.get_profile() -> 'profile' ->> 'target_nclc', '8', 'meta mantida');
select throws_ok($$ select api.update_profile('{"user_id": "00000000-0000-4000-8000-00000000000b"}') $$,
  'PT422', 'VALIDATION_ERROR', 'perfil não aceita titular nem campo desconhecido');
select throws_ok($$ select api.update_profile('{"target_nclc": 3}') $$,
  'PT422', 'VALIDATION_ERROR', 'meta abaixo de 4 recusada');
select throws_ok($$ select api.update_profile('{"target_nclc": 7.5}') $$,
  'PT422', 'VALIDATION_ERROR', 'meta não inteira recusada');
select throws_ok($$ select api.update_profile('{"exam_date": "2027-02-30"}') $$,
  'PT422', 'VALIDATION_ERROR', 'data inexistente recusada');
select throws_ok($$ select api.update_profile('{}') $$,
  'PT422', 'VALIDATION_ERROR', 'atualização vazia recusada');

select is(api.set_consent('storage', true, '0.1.0') ->> 'granted', 'true', 'sessão própria concede armazenamento');
select ok(app.has_storage_consent(), 'armazenamento vigente');
select is(api.get_profile() -> 'consents' -> 1 ->> 'granted', 'false', 'estatísticas continuam independentes');
select throws_ok($$ select api.set_consent('marketing', true, '0.1.0') $$,
  'PT422', 'VALIDATION_ERROR', 'finalidade desconhecida recusada');

-- Token OAuth de A (ChatGPT) ----------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated","client_id":"cliente-sintetico"}', true);
select throws_ok($$ select api.set_consent('analytics', true, '0.1.0') $$,
  'PT403', 'FORBIDDEN', 'cliente OAuth não concede consentimento (ADR-19)');
select is(api.set_consent('storage', false, '0.1.0') ->> 'granted', 'false', 'cliente OAuth revoga o armazenamento');
select ok(not app.has_storage_consent(), 'revogação vale na hora (bloqueia gravações, BE-06)');
select is(
  (select array_agg(via order by recorded_at)::text from app.user_consents),
  '{first_party,oauth_client}', 'histórico guarda as duas decisões e o canal de cada uma'
);

-- B não vê nada de A ----------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
select is(api.get_profile() -> 'profile' -> 'target_nclc', 'null'::jsonb, 'B não vê a meta de A');
select is(api.get_profile() -> 'consents' -> 0 ->> 'granted', 'false', 'B não herda consentimento de A');

-- Sem titular --------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok($$ select api.get_profile() $$, 'PT401', 'UNAUTHENTICATED', 'perfil exige titular');

reset role;
select is((select count(*)::int from app.profiles
           where user_id in ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000b')),
  1, 'só A tem perfil gravado (B só leu)');

select * from finish();
rollback;
