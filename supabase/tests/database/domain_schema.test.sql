-- BE-03 — estrutura do domínio (schema app): integridade entre titulares, imutabilidade, transições
-- e cascata da exclusão de conta. Roda como postgres (dono das tabelas): testa o banco, não a RLS
-- (que é do BE-04). Dados 100% sintéticos; tudo numa transação desfeita no fim.

begin;
create extension if not exists pgtap with schema extensions;

select plan(38);

-- Tabelas -----------------------------------------------------------------------------------------
select tables_are('app', array[
  'assessment_methodologies', 'profiles', 'user_consents', 'exam_sessions', 'productions',
  'production_versions', 'assessments', 'identified_errors', 'exam_assessments',
  'exam_assessment_items', 'operation_receipts', 'deletion_log', 'service_settings', 'rate_counters'
], 'schema app tem exatamente as tabelas do domínio (mais log de exclusões, BE-08, e operação, BE-10)');

-- Dados sintéticos ----------------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'be03-a@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'be03-b@example.test');

insert into app.assessment_methodologies (version, reference_set_id, digest, changelog)
values ('0.0.0-test', 'sintetico', repeat('0', 64), 'Metodologia sintética de teste') on conflict (version) do nothing;

insert into app.productions (id, user_id, task_type, prompt_text, prompt_origin) values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 2, 'Enunciado sintético A', 'original_training'),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000000b', 1, 'Enunciado sintético B', 'original_training'),
  ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-00000000000a', 1, null, 'user_provided');

insert into app.production_versions (id, user_id, production_id, version_no, original_text, submitted_at) values
  ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-000000000001', 1, 'Texte synthétique A, version 1.', now()),
  ('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-000000000002', 1, 'Texte synthétique B.', now()),
  ('20000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-000000000003', 1, 'Autre texte A.', now());

insert into app.assessments (id, user_id, version_id, methodology_version, schema_version, plugin_version,
  source_kind, mode, status, score, limitations, compliance, word_counts) values
  ('30000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000001',
   '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 12, '[]', '{}', '{"original": 5}'),
  ('30000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000000b', '20000000-0000-4000-8000-000000000002',
   '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 9, '[]', '{}', '{"original": 3}'),
  ('30000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000003',
   '0.0.0-test', '0.1.0', '0.1.0', 'manual_import', 'individual', 'partial', null, '["Sem enunciado."]', '{}', '{"original": 3}');

insert into app.identified_errors (user_id, assessment_id, ordinal, category_code, kind, span_start, span_end, original, explanation)
values ('00000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-000000000001', 0, 'spelling', 'error', 0, 5, 'Texte', 'Erro sintético.');

insert into app.user_consents (user_id, purpose, granted, policy_version, via) values
  ('00000000-0000-4000-8000-00000000000a', 'storage', true, '0.1.0', 'first_party'),
  ('00000000-0000-4000-8000-00000000000b', 'storage', true, '0.1.0', 'first_party');

insert into app.exam_sessions (id, user_id, mode, status, started_at, submitted_at) values
  ('40000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 'untimed', 'submitted', now(), now());

insert into app.exam_assessments (id, user_id, session_id, methodology_version, schema_version, plugin_version,
  source_kind, status, limitations, compliance, summary_md) values
  ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', '40000000-0000-4000-8000-000000000001',
   '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'indeterminate', '["Tâche 3 não enviada."]', '{}', 'Resumo sintético.');

insert into app.operation_receipts (user_id, operation, request_id, payload_hash, result) values
  ('00000000-0000-4000-8000-00000000000a', 'save_assessment', '60000000-0000-4000-8000-000000000001', repeat('a', 64), '{}');

-- Hash e integridade entre titulares -----------------------------------------------------------------
select is(
  (select content_hash from app.production_versions where id = '20000000-0000-4000-8000-000000000001'),
  encode(sha256(convert_to('Texte synthétique A, version 1.', 'UTF8')), 'hex'),
  'content_hash calculado pelo banco (sha256 do texto em UTF-8)'
);

select throws_ok(
  $$ insert into app.production_versions (user_id, production_id, version_no, original_text, submitted_at)
     values ('00000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-000000000001', 2, 'Intrus.', now()) $$,
  '23503', null, 'versão de B não se liga a produção de A (FK composta)'
);

select throws_ok(
  $$ insert into app.production_versions (user_id, production_id, parent_version_id, version_no, original_text, submitted_at)
     values ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-000000000001',
             '20000000-0000-4000-8000-000000000003', 2, 'Revisão.', now()) $$,
  '23503', null, 'versão de origem precisa ser da mesma produção'
);

select lives_ok(
  $$ insert into app.production_versions (id, user_id, production_id, parent_version_id, version_no, original_text, submitted_at)
     values ('20000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-00000000000a',
             '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 2, 'Texte A, version 2.', now()) $$,
  'revisão ligada à versão anterior da mesma produção'
);

select throws_ok(
  $$ insert into app.production_versions (user_id, production_id, version_no, original_text, submitted_at)
     values ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-000000000001', 2, 'Duplicata.', now()) $$,
  '23505', null, 'número de versão único por produção'
);

select throws_ok(
  $$ insert into app.assessments (user_id, version_id, methodology_version, schema_version, plugin_version,
       source_kind, mode, status, score, compliance, word_counts)
     values ('00000000-0000-4000-8000-00000000000b', '20000000-0000-4000-8000-000000000001',
             '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 10, '{}', '{}') $$,
  '23503', null, 'avaliação de B não se liga a versão de A'
);

select throws_ok(
  $$ insert into app.identified_errors (user_id, assessment_id, ordinal, category_code, kind, span_start, span_end, original, explanation)
     values ('00000000-0000-4000-8000-00000000000b', '30000000-0000-4000-8000-000000000001', 1, 'spelling', 'error', 0, 5, 'Texte', 'x') $$,
  '23503', null, 'erro de B não se liga a avaliação de A'
);

select throws_ok(
  $$ insert into app.assessments (user_id, version_id, methodology_version, schema_version, plugin_version,
       source_kind, mode, status, score, compliance, word_counts)
     values ('00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000001',
             '9.9.9', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 10, '{}', '{}') $$,
  '23503', null, 'avaliação exige metodologia existente'
);

-- Imutabilidade -------------------------------------------------------------------------------------
select throws_ok(
  $$ update app.production_versions set original_text = 'Reescrito.' where id = '20000000-0000-4000-8000-000000000001' $$,
  'PT409', 'IMMUTABLE', 'versão submetida não muda'
);
select throws_ok(
  $$ update app.assessments set score = 20 where id = '30000000-0000-4000-8000-000000000001' $$,
  'PT409', 'IMMUTABLE', 'avaliação não muda'
);
select throws_ok(
  $$ update app.identified_errors set kind = 'style' where assessment_id = '30000000-0000-4000-8000-000000000001' $$,
  'PT409', 'IMMUTABLE', 'erro identificado não muda'
);
select throws_ok(
  $$ update app.user_consents set granted = false where user_id = '00000000-0000-4000-8000-00000000000a' $$,
  'PT409', 'IMMUTABLE', 'consentimento é histórico: revogar é inserir uma decisão nova'
);
select throws_ok(
  $$ update app.assessment_methodologies set digest = repeat('1', 64) where version = '0.0.0-test' $$,
  'PT409', 'IMMUTABLE', 'metodologia não muda'
);
select throws_ok(
  $$ update app.exam_assessments set status = 'complete' where id = '50000000-0000-4000-8000-000000000001' $$,
  'PT409', 'IMMUTABLE', 'resultado global não muda'
);
select throws_ok(
  $$ update app.operation_receipts set payload_hash = repeat('b', 64) $$,
  'PT409', 'IMMUTABLE', 'recibo não muda'
);

-- Rascunho (E4) muda texto e hash até ser submetido ---------------------------------------------------
insert into app.productions (id, user_id, task_type, prompt_origin) values
  ('10000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-00000000000a', 1, 'user_provided');
insert into app.production_versions (id, user_id, production_id, version_no, original_text, status, submitted_at)
values ('20000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-00000000000a',
        '10000000-0000-4000-8000-000000000009', 1, 'Brouillon.', 'draft', null);
select lives_ok(
  $$ update app.production_versions set original_text = 'Brouillon révisé.', status = 'submitted', submitted_at = now()
     where id = '20000000-0000-4000-8000-000000000009' $$,
  'rascunho pode ser revisado e submetido'
);
select is(
  (select content_hash from app.production_versions where id = '20000000-0000-4000-8000-000000000009'),
  encode(sha256(convert_to('Brouillon révisé.', 'UTF8')), 'hex'),
  'hash recalculado na submissão do rascunho'
);

-- Restrições de domínio -----------------------------------------------------------------------------
select throws_ok(
  $$ insert into app.assessment_methodologies (version, reference_set_id, digest) values ('1.0.0', 'x', 'nao-hex') $$,
  '23514', null, 'digest da metodologia é sha256 em hexadecimal'
);
select throws_ok(
  $$ insert into app.productions (user_id, task_type, prompt_origin, source_documents)
     values ('00000000-0000-4000-8000-00000000000a', 1, 'user_provided', '[{"title": null, "text": "Doc."}]') $$,
  '23514', null, 'só a Tâche 3 tem documentos'
);
select throws_ok(
  $$ insert into app.assessments (user_id, version_id, methodology_version, schema_version, plugin_version,
       source_kind, mode, status, score, score_min, score_max, compliance, word_counts)
     values ('00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000001',
             '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 15, 10, 12, '{}', '{}') $$,
  '23514', null, 'nota fora da faixa é recusada'
);
select throws_ok(
  $$ insert into app.assessments (user_id, version_id, methodology_version, schema_version, plugin_version,
       source_kind, mode, status, compliance, word_counts)
     values ('00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000001',
             '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'partial', '{}', '{}') $$,
  '23514', null, 'estimativa indeterminada exige limitação (sem nota inventada)'
);
select throws_ok(
  $$ insert into app.assessments (user_id, version_id, methodology_version, schema_version, plugin_version,
       source_kind, mode, status, score, compliance, word_counts)
     values ('00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000001',
             '0.0.0-test', '0.1.0', '0.1.0', 'chatgpt', 'individual', 'complete', 10, '{}', '{}') $$,
  '23514', null, 'origem só mcp ou manual_import (ADR-16)'
);
select throws_ok(
  $$ insert into app.identified_errors (user_id, assessment_id, ordinal, category_code, kind, span_start, span_end, original, explanation)
     values ('00000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-000000000001', 5, 'spelling', 'error', 4, 4, 'x', 'x') $$,
  '23514', null, 'trecho do erro exige fim depois do início'
);
select throws_ok(
  $$ insert into app.exam_assessments (user_id, session_id, methodology_version, schema_version, plugin_version,
       source_kind, status, global_score, limitations, compliance, summary_md)
     values ('00000000-0000-4000-8000-00000000000a', '40000000-0000-4000-8000-000000000001',
             '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'indeterminate', 11, '["x"]', '{}', 'x') $$,
  '23514', null, 'resultado global indeterminado não tem nota'
);

-- Linhas do resultado global -------------------------------------------------------------------------
select throws_ok(
  $$ insert into app.exam_assessment_items (exam_assessment_id, user_id, task_type, assessment_id, missing_reason)
     values ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 2,
             '30000000-0000-4000-8000-000000000001', 'omitted') $$,
  '23514', null, 'linha tem avaliação ou motivo de ausência, não os dois'
);
select throws_ok(
  $$ insert into app.exam_assessment_items (exam_assessment_id, user_id, task_type, assessment_id)
     values ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 1,
             '30000000-0000-4000-8000-000000000001') $$,
  'PT422', 'VALIDATION_ERROR', 'avaliação da Tâche 2 não entra na linha da Tâche 1'
);
select throws_ok(
  $$ insert into app.exam_assessment_items (exam_assessment_id, user_id, task_type, assessment_id)
     values ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 1,
             '30000000-0000-4000-8000-000000000002') $$,
  '23503', null, 'resultado de A não cita avaliação de B'
);
select lives_ok(
  $$ insert into app.exam_assessment_items (exam_assessment_id, user_id, task_type, assessment_id, missing_reason) values
       ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 2, '30000000-0000-4000-8000-000000000001', null),
       ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 1, '30000000-0000-4000-8000-000000000003', null),
       ('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 3, null, 'not_submitted') $$,
  'três linhas coerentes: duas avaliações da tarefa certa e uma ausência'
);
select throws_ok(
  $$ delete from app.assessments where id = '30000000-0000-4000-8000-000000000001' $$,
  '23503', null, 'avaliação citada num resultado global não some sozinha (BE-08 exclui o resultado antes)'
);

-- Sessões ---------------------------------------------------------------------------------------------
select throws_ok(
  $$ update app.exam_sessions set status = 'active' where id = '40000000-0000-4000-8000-000000000001' $$,
  'PT409', 'VERSION_CONFLICT', 'sessão submetida não volta a ativa'
);
insert into app.exam_sessions (id, user_id, mode, status) values
  ('40000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000000a', 'timed', 'draft');
select throws_ok(
  $$ update app.exam_sessions set status = 'active', started_at = now() where id = '40000000-0000-4000-8000-000000000002' $$,
  '23514', null, 'simulado cronometrado só começa com prazo do servidor'
);
select lives_ok(
  $$ update app.exam_sessions set status = 'active', started_at = now(), deadline_at = now() + interval '60 minutes',
       timing_source = 'server' where id = '40000000-0000-4000-8000-000000000002' $$,
  'simulado começa com prazo de 60 min do servidor'
);
select throws_ok(
  $$ update app.exam_sessions set deadline_at = deadline_at + interval '10 minutes' where id = '40000000-0000-4000-8000-000000000002' $$,
  'PT409', 'IMMUTABLE', 'prazo não é prorrogado depois do início'
);
insert into app.productions (user_id, session_id, task_type, prompt_origin) values
  ('00000000-0000-4000-8000-00000000000a', '40000000-0000-4000-8000-000000000002', 1, 'original_training');
select throws_ok(
  $$ insert into app.productions (user_id, session_id, task_type, prompt_origin)
     values ('00000000-0000-4000-8000-00000000000a', '40000000-0000-4000-8000-000000000002', 1, 'original_training') $$,
  '23505', null, 'uma produção por tarefa no simulado'
);

-- Exclusão de conta: cascata completa, sem tocar no outro titular --------------------------------------
select lives_ok(
  $$ delete from auth.users where id = '00000000-0000-4000-8000-00000000000a' $$,
  'excluir o usuário A apaga em cascata, inclusive resultados globais que citam avaliações'
);
select is(
  (select count(*)::int from (
     select user_id from app.productions union all select user_id from app.production_versions
     union all select user_id from app.assessments union all select user_id from app.identified_errors
     union all select user_id from app.exam_sessions union all select user_id from app.exam_assessments
     union all select user_id from app.exam_assessment_items union all select user_id from app.user_consents
     union all select user_id from app.operation_receipts union all select user_id from app.profiles
   ) t where user_id = '00000000-0000-4000-8000-00000000000a'),
  0, 'nenhuma linha de A sobra em nenhuma tabela'
);
select is(
  (select count(*)::int from app.assessments where user_id = '00000000-0000-4000-8000-00000000000b'),
  1, 'dados de B intactos'
);

select * from finish();
rollback;
