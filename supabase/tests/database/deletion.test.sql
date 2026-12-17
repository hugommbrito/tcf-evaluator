-- BE-08 — exclusão com integridade dos resultados globais, recibos, exportação, exclusão de conta e
-- reaplicação das exclusões depois de um restore. Dados 100% sintéticos; transação desfeita no fim.

begin;
create extension if not exists pgtap with schema extensions;

select plan(28);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'be08-a@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'be08-b@example.test');
insert into app.assessment_methodologies (version, reference_set_id, digest)
values ('0.0.0-test', 'sintetico', repeat('0', 64)) on conflict (version) do nothing;

-- A: produção P1 (Tâche 2) com versões 1 e 2; produção P2 (Tâche 1). B: produção PB.
insert into app.productions (id, user_id, task_type, prompt_origin) values
  ('10000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', 2, 'user_provided'),
  ('10000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000000a', 1, 'user_provided'),
  ('10000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000b', 1, 'user_provided');
insert into app.production_versions (id, user_id, production_id, parent_version_id, version_no, original_text, submitted_at) values
  ('20000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000a1', null, 1, 'Texte A, v1.', now()),
  ('20000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000a1', '20000000-0000-4000-8000-0000000000a1', 2, 'Texte A, v2.', now()),
  ('20000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000a2', null, 1, 'Texte A, tâche 1.', now()),
  ('20000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-0000000000b1', null, 1, 'Texte B.', now());
insert into app.assessments (id, user_id, version_id, methodology_version, schema_version, plugin_version, source_kind, mode, status, score, compliance, word_counts) values
  ('30000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-0000000000a1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 10, '{}', '{}'),
  ('30000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-0000000000a2', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 12, '{}', '{}'),
  ('30000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-0000000000a3', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 11, '{}', '{}'),
  ('30000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000b', '20000000-0000-4000-8000-0000000000b1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 9, '{}', '{}');
insert into app.identified_errors (user_id, assessment_id, ordinal, category_code, kind, span_start, span_end, original, explanation) values
  ('00000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a1', 0, 'spelling', 'error', 0, 5, 'Texte', 'x');
insert into app.exam_sessions (id, user_id, mode, status, started_at, submitted_at) values
  ('40000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', 'untimed', 'submitted', now(), now());
insert into app.exam_assessments (id, user_id, session_id, methodology_version, schema_version, plugin_version, source_kind, status, limitations, compliance, summary_md) values
  ('50000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', '40000000-0000-4000-8000-0000000000a1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'partial', '["Tâche 3 não enviada."]', '{}', 'Resumo.');
insert into app.exam_assessment_items (exam_assessment_id, user_id, task_type, assessment_id, missing_reason) values
  ('50000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', 1, '30000000-0000-4000-8000-0000000000a3', null),
  ('50000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', 2, '30000000-0000-4000-8000-0000000000a1', null),
  ('50000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', 3, null, 'not_submitted');
insert into app.operation_receipts (user_id, operation, request_id, payload_hash, result) values
  ('00000000-0000-4000-8000-00000000000a', 'save_assessment', '60000000-0000-4000-8000-0000000000a1', repeat('a', 64),
   '{"production_id":"10000000-0000-4000-8000-0000000000a1","version_id":"20000000-0000-4000-8000-0000000000a1","version_no":1,"assessment_id":"30000000-0000-4000-8000-0000000000a1"}'),
  ('00000000-0000-4000-8000-00000000000a', 'save_exam_assessment', '60000000-0000-4000-8000-0000000000e1', repeat('e', 64),
   '{"session_id":"40000000-0000-4000-8000-0000000000a1","exam_assessment_id":"50000000-0000-4000-8000-0000000000a1"}');
insert into app.user_consents (user_id, purpose, granted, policy_version, via) values
  ('00000000-0000-4000-8000-00000000000a', 'storage', true, '0.1.0', 'first_party');

-- A, sessão própria ----------------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

select throws_ok($$ select api.delete_assessment('30000000-0000-4000-8000-0000000000a1', false) $$,
  'PT422', 'VALIDATION_ERROR', 'exclusão sem confirmação explícita recusada');
select is(
  api.delete_assessment('30000000-0000-4000-8000-0000000000a1', true) -> 'exam_assessments_removed',
  '["50000000-0000-4000-8000-0000000000a1"]'::jsonb,
  'excluir avaliação usada no resultado global exclui o resultado junto e informa'
);
select is((select count(*)::int from app.assessments where id = '30000000-0000-4000-8000-0000000000a1'), 0, 'avaliação excluída');
select is((select count(*)::int from app.identified_errors), 0, 'erros da avaliação excluídos');
select is((select count(*)::int from app.exam_assessments), 0, 'resultado global dependente excluído (sem citar registro apagado)');
select is((select count(*)::int from app.exam_sessions), 0, 'sessão não cronometrada vazia removida');
select is((select count(*)::int from app.operation_receipts), 0,
  'recibos das gravações excluídas removidos (retentativa antiga não responde already_saved)');
select is((select count(*)::int from app.assessments where id = '30000000-0000-4000-8000-0000000000a3'), 1,
  'outra avaliação que estava no mesmo resultado global continua');
select is((select count(*)::int from app.production_versions where production_id = '10000000-0000-4000-8000-0000000000a1'), 2,
  'excluir avaliação não apaga o texto (versões continuam)');

select is(api.delete_production('10000000-0000-4000-8000-0000000000a1', true) ->> 'assessments_removed', '1',
  'excluir produção remove as avaliações das versões');
select is((select count(*)::int from app.production_versions where production_id = '10000000-0000-4000-8000-0000000000a1'), 0,
  'versões da produção excluídas');
select throws_ok($$ select api.delete_production('10000000-0000-4000-8000-0000000000b1', true) $$,
  'PT404', 'NOT_FOUND', 'A não exclui produção de B');
select throws_ok($$ select api.delete_assessment('30000000-0000-4000-8000-0000000000b1', true) $$,
  'PT404', 'NOT_FOUND', 'A não exclui avaliação de B');

select is(jsonb_array_length(api.export_my_data() -> 'assessments'), 1, 'exportação traz o que sobrou (uma avaliação)');
select is(api.export_my_data() -> 'assessments' -> 0 -> 'input' ->> 'original_text', 'Texte A, tâche 1.',
  'exportação traz o texto original');
select is(jsonb_array_length(api.export_my_data() -> 'consent_history'), 1, 'exportação traz o histórico de consentimentos');

-- Token OAuth de A (ChatGPT) não exclui a conta -------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated","client_id":"cliente-sintetico"}', true);
select throws_ok($$ select api.delete_account('EXCLUIR MINHA CONTA') $$,
  'PT403', 'FORBIDDEN', 'cliente OAuth não exclui a conta (ADR-19)');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ select api.delete_account('excluir') $$,
  'PT422', 'VALIDATION_ERROR', 'confirmação reforçada exige o texto exato');
select is(api.delete_account('EXCLUIR MINHA CONTA') ->> 'deleted', 'true', 'titular exclui a própria conta');

-- Conferência como postgres --------------------------------------------------------------------------------
reset role;
select is((select count(*)::int from auth.users where id = '00000000-0000-4000-8000-00000000000a'), 0, 'usuário removido do Auth');
select is(
  (select count(*)::int from (
     select user_id from app.productions union all select user_id from app.assessments
     union all select user_id from app.user_consents union all select user_id from app.operation_receipts
   ) t where user_id = '00000000-0000-4000-8000-00000000000a'),
  0, 'nenhum dado de A sobra'
);
select is(
  (select array_agg(scope order by id)::text from app.deletion_log where user_id = '00000000-0000-4000-8000-00000000000a'),
  '{exam_assessment,assessment,production,account}', 'log de exclusões registra escopo e alvo, sem conteúdo'
);
select is((select count(*)::int from app.assessments where user_id = '00000000-0000-4000-8000-00000000000b'), 1, 'dados de B intactos');
select ok(
  not has_function_privilege('authenticated', 'app.reapply_deletions(timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'app.purge_deletion_log(interval)', 'execute'),
  'reaplicação e expurgo são só da operação'
);

-- Restore simulado: dados de A voltam do backup; a reaplicação os remove de novo ---------------------------
insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000000a', 'be08-a@example.test');
insert into app.productions (id, user_id, task_type, prompt_origin) values
  ('10000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000000a', 1, 'user_provided');
-- now() é o início desta transação: só as exclusões feitas neste teste (o banco pode ter outras).
select is(app.reapply_deletions(now()), 4, 'reaplica as quatro exclusões registradas');
select is((select count(*)::int from auth.users where id = '00000000-0000-4000-8000-00000000000a'), 0,
  'conta excluída não volta com o restore');
select is((select count(*)::int from app.productions where user_id = '00000000-0000-4000-8000-00000000000a'), 0,
  'dados restaurados de A removidos de novo');
update app.deletion_log set deleted_at = now() - interval '40 days' where user_id = '00000000-0000-4000-8000-00000000000a';
select is(app.purge_deletion_log(interval '30 days'), 4, 'expurgo do log depois da retenção de 30 dias');

select * from finish();
rollback;
