-- BE-04 — RLS, privilégios e regras do token, testados com os papéis reais (authenticated, anon) e
-- claims simuladas: sessão própria de A (portal), token OAuth de A (cliente com client_id, como o
-- ChatGPT), token sem titular e anon. Dados 100% sintéticos; transação desfeita no fim.

begin;
create extension if not exists pgtap with schema extensions;

select plan(34);

-- Dados sintéticos (como postgres) --------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'be04-a@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'be04-b@example.test');
insert into app.assessment_methodologies (version, reference_set_id, digest) values ('0.0.0-test', 'sintetico', repeat('0', 64)) on conflict (version) do nothing;

insert into app.profiles (user_id, target_nclc) values
  ('00000000-0000-4000-8000-00000000000a', 7), ('00000000-0000-4000-8000-00000000000b', 9);
insert into app.productions (id, user_id, task_type, prompt_origin) values
  ('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', 2, 'user_provided'),
  ('10000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', 2, 'user_provided');
insert into app.production_versions (id, user_id, production_id, version_no, original_text, submitted_at) values
  ('20000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', 1, 'Texte A.', now()),
  ('20000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000b', 1, 'Texte B.', now());
insert into app.assessments (id, user_id, version_id, methodology_version, schema_version, plugin_version, source_kind, mode, status, score, compliance, word_counts) values
  ('30000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-00000000000a', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 12, '{}', '{}'),
  ('30000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', '20000000-0000-4000-8000-00000000000b', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 8, '{}', '{}');
insert into app.identified_errors (user_id, assessment_id, ordinal, category_code, kind, span_start, span_end, original, explanation) values
  ('00000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-00000000000a', 0, 'spelling', 'error', 0, 5, 'Texte', 'x'),
  ('00000000-0000-4000-8000-00000000000b', '30000000-0000-4000-8000-00000000000b', 0, 'spelling', 'error', 0, 5, 'Texte', 'x');
insert into app.user_consents (user_id, purpose, granted, policy_version, via) values
  ('00000000-0000-4000-8000-00000000000b', 'storage', true, '0.1.0', 'first_party');
insert into app.operation_receipts (user_id, operation, request_id, payload_hash, result) values
  ('00000000-0000-4000-8000-00000000000b', 'save_assessment', '60000000-0000-4000-8000-00000000000b', repeat('b', 64), '{}');

-- Estrutura -----------------------------------------------------------------------------------------
select is_empty(
  $$ select c.relname from pg_class c
     where c.relnamespace = 'app'::regnamespace and c.relkind = 'r' and c.relname <> 'deletion_log'
       and not exists (select 1 from pg_policy p where p.polrelid = c.oid) $$,
  'toda tabela de app tem política (exceto o log de exclusões, só operacional)'
);
select ok(
  not has_table_privilege('authenticated', 'app.deletion_log', 'select')
  and not has_table_privilege('authenticated', 'app.deletion_log', 'insert')
  and not exists (select 1 from pg_policy where polrelid = 'app.deletion_log'::regclass),
  'log de exclusões: sem política e sem privilégio para authenticated'
);
select is_empty(
  $$ select table_name from information_schema.role_table_grants
     where table_schema = 'app' and grantee = 'authenticated' and privilege_type = 'UPDATE' $$,
  'authenticated sem UPDATE de tabela inteira em app (só colunas do perfil)'
);
select ok(
  not has_column_privilege('authenticated', 'app.profiles', 'user_id', 'update'),
  'titular do perfil não pode ser trocado'
);
-- SET ROLE é checado contra o usuário da sessão (no PostgREST, authenticator), não contra o papel
-- corrente; o que protege é o cliente não executar SQL livre: só chama funções do schema api.
-- Aqui: os papéis da API não herdam privilégios administrativos.
select ok(
  not pg_has_role('authenticated', 'service_role', 'usage') and not pg_has_role('authenticated', 'postgres', 'usage')
  and not pg_has_role('anon', 'authenticated', 'usage'),
  'authenticated não herda service_role nem postgres; anon não herda authenticated'
);

-- Sessão própria de A (portal / tela de consentimento) -------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

select is((select count(*)::int from app.productions), 1, 'A vê só a própria produção');
select is((select count(*)::int from app.production_versions), 1, 'A vê só a própria versão');
select is((select count(*)::int from app.assessments), 1, 'A vê só a própria avaliação');
select is((select count(*)::int from app.identified_errors), 1, 'A vê só os próprios erros');
select is((select count(*)::int from app.user_consents) + (select count(*)::int from app.operation_receipts), 0,
  'A não vê consentimentos nem recibos de B');
select is((select count(*)::int from app.profiles), 1, 'A vê só o próprio perfil');
select is_empty(
  $$ select id from app.assessments where id = '30000000-0000-4000-8000-00000000000b' $$,
  'A não lê a avaliação de B nem pelo id'
);
-- Todas as versões gravadas por migration (desde o COR-01, 1.0.0-rc.1) e a sintética do teste.
select is(
  (select count(*)::int from app.assessment_methodologies),
  (select count(*)::int from app.assessment_methodologies where version in ('0.0.0-test', '1.0.0-rc.1')),
  'metodologias são legíveis'
);

select throws_ok(
  $$ insert into app.productions (user_id, task_type, prompt_origin)
     values ('00000000-0000-4000-8000-00000000000b', 1, 'user_provided') $$,
  '42501', null, 'A não grava em nome de B'
);
select throws_ok(
  $$ insert into app.production_versions (user_id, production_id, version_no, original_text, submitted_at)
     values ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000b', 2, 'Intrus.', now()) $$,
  '23503', null, 'A não acrescenta versão à produção de B'
);
select throws_ok(
  $$ insert into app.assessments (user_id, version_id, methodology_version, schema_version, plugin_version, source_kind, mode, status, score, compliance, word_counts)
     values ('00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-00000000000a', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 10, '{}', '{}') $$,
  '42501', null, 'sessão própria não grava origem mcp (ADR-16)'
);
select lives_ok(
  $$ insert into app.assessments (user_id, version_id, methodology_version, schema_version, plugin_version, source_kind, mode, status, score, compliance, word_counts)
     values ('00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-00000000000a', '0.0.0-test', '0.1.0', '0.1.0', 'manual_import', 'individual', 'complete', 10, '{}', '{}') $$,
  'sessão própria grava com origem manual_import'
);
with u as (update app.profiles set target_nclc = 4 where user_id = '00000000-0000-4000-8000-00000000000b' returning 1)
select is((select count(*)::int from u), 0, 'A não altera o perfil de B');
with u as (update app.profiles set target_nclc = 8 returning 1)
select is((select count(*)::int from u), 1, 'A altera só o próprio perfil');
select throws_ok(
  $$ update app.profiles set user_id = '00000000-0000-4000-8000-00000000000b' $$,
  '42501', null, 'A não troca o titular do perfil'
);
select throws_ok(
  $$ update app.assessments set score = 20 $$,
  '42501', null, 'avaliação não tem UPDATE para authenticated'
);
with d as (delete from app.assessments where id = '30000000-0000-4000-8000-00000000000b' returning 1)
select is((select count(*)::int from d), 0, 'A não exclui a avaliação de B');
select throws_ok($$ truncate app.assessments $$, '42501', null, 'A não faz TRUNCATE');
select lives_ok(
  $$ insert into app.user_consents (user_id, purpose, granted, policy_version, via)
     values ('00000000-0000-4000-8000-00000000000a', 'storage', true, '0.1.0', 'first_party') $$,
  'sessão própria concede consentimento'
);
select throws_ok(
  $$ insert into app.user_consents (user_id, purpose, granted, policy_version, via)
     values ('00000000-0000-4000-8000-00000000000a', 'analytics', false, '0.1.0', 'oauth_client') $$,
  '42501', null, 'canal do consentimento vem do token, não do cliente'
);

-- Token OAuth de A (cliente com client_id, como o ChatGPT) ------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated","client_id":"cliente-sintetico"}', true);

select throws_ok(
  $$ insert into app.user_consents (user_id, purpose, granted, policy_version, via)
     values ('00000000-0000-4000-8000-00000000000a', 'analytics', true, '0.1.0', 'oauth_client') $$,
  '42501', null, 'cliente OAuth não concede consentimento (ADR-19)'
);
select lives_ok(
  $$ insert into app.user_consents (user_id, purpose, granted, policy_version, via)
     values ('00000000-0000-4000-8000-00000000000a', 'storage', false, '0.1.0', 'oauth_client') $$,
  'cliente OAuth revoga consentimento'
);
select throws_ok(
  $$ insert into app.assessments (user_id, version_id, methodology_version, schema_version, plugin_version, source_kind, mode, status, score, compliance, word_counts)
     values ('00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-00000000000a', '0.0.0-test', '0.1.0', '0.1.0', 'manual_import', 'individual', 'complete', 10, '{}', '{}') $$,
  '42501', null, 'cliente OAuth não se passa por importação manual (ADR-16)'
);
select is(app.token_source_kind(), 'mcp', 'origem derivada do token OAuth = mcp');

-- Token sem titular ------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select is((select count(*)::int from app.productions), 0, 'token sem titular não vê nada');
select throws_ok($$ select app.require_user() $$, 'PT401', 'UNAUTHENTICATED', 'função exige titular');

-- anon --------------------------------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select count(*) from app.productions $$, '42501', null, 'anon não entra no schema app');
select throws_ok($$ select app.token_source_kind() $$, '42501', null, 'anon não executa funções de app');

-- Conferência final como postgres -----------------------------------------------------------------------------
reset role;
select is(
  (select count(*)::int from app.assessments where user_id = '00000000-0000-4000-8000-00000000000b'),
  1, 'dados de B intactos depois de todas as tentativas de A'
);

select * from finish();
rollback;
