-- BE-10 — operação: pausa de gravações (cota), limite de taxa, retrato de saúde sem dados pessoais,
-- limpeza de clientes OAuth abandonados e funções só da operação. Dados 100% sintéticos.

begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000000a', 'be10-a@example.test');
insert into app.assessment_methodologies (version, reference_set_id, digest)
values ('0.0.0-test', 'sintetico', repeat('0', 64)) on conflict (version) do nothing;
insert into app.user_consents (user_id, purpose, granted, policy_version, via)
values ('00000000-0000-4000-8000-00000000000a', 'storage', true, '0.1.0', 'first_party');

create temp table tpl (payload jsonb);
insert into tpl values ($json$
{"schema_version":"0.1.0","plugin_version":"0.1.0","methodology_version":"0.0.0-test",
 "request_id":"00000000-0000-4000-8000-0000000000a1","mode":"individual","task_type":1,"link":{"kind":"new"},
 "input":{"prompt_text":null,"prompt_origin":"user_provided","source_documents":[],"original_text":"Texte synthétique.","part_boundaries":null},
 "assessment":{"status":"partial","estimate":{"score":null,"range":null,"cefr":null,"nclc":null,"nclc_range":null,"nclc_kind":"conditional","limitations":["Sintético."]},
   "compliance":{"items":[],"risk_a1_not_attained":"not_verifiable"},"word_counts":{"original":2,"corrected":null,"improved":null,"original_parts":null},
   "criteria":[],"sections":[],"corrected":null,"improved":null,"errors":[],"references":[],"model_label":null}}
$json$);
grant select on tpl to authenticated;

-- Funções de operação fora do alcance da API -----------------------------------------------------------
select ok(
  not has_function_privilege('authenticated', 'app.set_writes_paused(boolean)', 'execute')
  and not has_function_privilege('authenticated', 'app.health_snapshot(bigint)', 'execute')
  and not has_function_privilege('authenticated', 'app.purge_unused_oauth_clients(interval)', 'execute')
  and not has_function_privilege('authenticated', 'app.purge_rate_counters()', 'execute'),
  'pausa, retrato de saúde e limpezas são só da operação'
);
select ok(not has_table_privilege('authenticated', 'app.service_settings', 'update'), 'titular não muda a configuração do serviço');

-- Pausa de gravações (cota) ----------------------------------------------------------------------------
select lives_ok($$ select app.set_writes_paused(true) $$, 'operação pausa novas gravações');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ select api.save_assessment((select payload from tpl)) $$,
  'PT503', 'QUOTA_LIMIT', 'com gravações pausadas: QUOTA_LIMIT, nada salvo');
select lives_ok($$ select api.list_assessments() $$, 'leitura continua durante a pausa');
select lives_ok($$ select api.export_my_data() $$, 'exportação continua durante a pausa');
reset role;
select lives_ok($$ select app.set_writes_paused(false) $$, 'operação retoma');

-- Limite de taxa ----------------------------------------------------------------------------------------
update app.service_settings set value = '2' where key = 'save_rate_per_hour';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
select is(api.save_assessment((select payload from tpl)) ->> 'status', 'saved', 'primeira gravação na hora');
select is(api.save_assessment((select payload from tpl)) ->> 'status', 'already_saved', 'segunda (retentativa) ainda dentro do limite');
select throws_ok($$ select api.save_assessment((select payload from tpl)) $$,
  'PT429', 'RATE_LIMIT', 'acima do limite da hora: RATE_LIMIT');
select is((select count from app.rate_counters), 2, 'contador por titular e janela; a chamada recusada desfaz o próprio incremento');
reset role;

-- Retrato de saúde --------------------------------------------------------------------------------------
select ok(app.health_snapshot() ?& array['db_bytes', 'db_usage_pct', 'db_status', 'users', 'assessments', 'oauth_clients', 'writes_paused'],
  'retrato de saúde traz tamanho, faixa, contagens e pausa');
select ok(app.health_snapshot()::text !~ '@|Texte|00000000-0000-4000-8000', 'retrato de saúde sem e-mail, texto ou id');
select is(app.health_snapshot(1) ->> 'db_status', 'critical', 'cota estourada vira critical (faixas 70/85/95%)');

-- Clientes OAuth abandonados -------------------------------------------------------------------------------
insert into auth.oauth_clients (id, registration_type, client_type, client_name, redirect_uris, grant_types, created_at, updated_at, token_endpoint_auth_method) values
  ('70000000-0000-4000-8000-000000000001', 'dynamic', 'public', 'abandonado', 'http://localhost/cb', 'authorization_code', now() - interval '10 days', now(), 'none'),
  ('70000000-0000-4000-8000-000000000002', 'dynamic', 'public', 'em uso', 'http://localhost/cb', 'authorization_code', now() - interval '10 days', now(), 'none');
insert into auth.oauth_consents (id, user_id, client_id, scopes)
values (gen_random_uuid(), '00000000-0000-4000-8000-00000000000a', '70000000-0000-4000-8000-000000000002', 'openid');
select is(app.purge_unused_oauth_clients(interval '7 days'), 1, 'remove só o cliente sem consentimento e antigo');
select is((select count(*)::int from auth.oauth_clients where id = '70000000-0000-4000-8000-000000000002'), 1,
  'cliente com consentimento fica');

select * from finish();
rollback;
