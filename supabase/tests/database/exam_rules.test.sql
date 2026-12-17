-- COR-07 — regras do resultado global: só avaliações do modo completo; tarefa não enviada → indeterminado;
-- tarefa omitida → risco oficial; prova completa com as três tarefas aceita. Dados 100% sintéticos.

begin;
create extension if not exists pgtap with schema extensions;

select plan(8);

insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000007a', 'cor07-a@example.test');
insert into app.assessment_methodologies (version, reference_set_id, digest)
values ('0.0.0-test', 'sintetico', repeat('0', 64)) on conflict (version) do nothing;
insert into app.productions (id, user_id, task_type, prompt_origin) values
  ('17000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000007a', 1, 'user_provided'),
  ('17000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000007a', 2, 'user_provided'),
  ('17000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-00000000007a', 3, 'user_provided'),
  ('17000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-00000000007a', 1, 'user_provided');
insert into app.production_versions (id, user_id, production_id, version_no, original_text, submitted_at) values
  ('27000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000007a', '17000000-0000-4000-8000-000000000001', 1, 'Texte 1.', now()),
  ('27000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000007a', '17000000-0000-4000-8000-000000000002', 1, 'Texte 2.', now()),
  ('27000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-00000000007a', '17000000-0000-4000-8000-000000000003', 1, 'Texte 3.', now()),
  ('27000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-00000000007a', '17000000-0000-4000-8000-000000000011', 1, 'Texte avulso.', now());
insert into app.assessments (id, user_id, version_id, methodology_version, schema_version, plugin_version,
  source_kind, mode, status, score, compliance, word_counts) values
  ('37000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000007a', '27000000-0000-4000-8000-000000000001', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'complete', 'complete', 9, '{}', '{}'),
  ('37000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000007a', '27000000-0000-4000-8000-000000000002', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'complete', 'complete', 12, '{}', '{}'),
  ('37000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-00000000007a', '27000000-0000-4000-8000-000000000003', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'complete', 'complete', 14, '{}', '{}'),
  ('37000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-00000000007a', '27000000-0000-4000-8000-000000000011', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 10, '{}', '{}');

create temp table tpl (payload jsonb not null);
insert into tpl values ($json$
{"schema_version":"0.1.0","plugin_version":"0.1.0","methodology_version":"0.0.0-test",
 "request_id":"00000000-0000-4000-8000-000000000700","session_id":null,
 "items":[{"task_type":1,"assessment_id":"37000000-0000-4000-8000-000000000001","missing_reason":null},
          {"task_type":2,"assessment_id":"37000000-0000-4000-8000-000000000002","missing_reason":null},
          {"task_type":3,"assessment_id":"37000000-0000-4000-8000-000000000003","missing_reason":null}],
 "status":"complete",
 "global_estimate":{"score":12,"range":null,"cefr":"B2","nclc":8,"nclc_range":null,"nclc_kind":"global_estimate","limitations":[]},
 "compliance":{"items":[],"risk_a1_not_attained":"none"},"summary_md":"Évaluation globale sintética.","references":[],"model_label":null}
$json$);
grant select on tpl to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000007a","role":"authenticated"}', true);
select lives_ok($$ select api.set_consent('storage', true, '0.1.0') $$, 'consentimento');

-- Exercício avulso (modo individual) no lugar da Tâche 1.
select throws_ok($$ select api.save_exam_assessment(jsonb_set(jsonb_set((select payload from tpl), '{items,0,assessment_id}',
    '"37000000-0000-4000-8000-000000000011"'), '{request_id}', '"00000000-0000-4000-8000-000000000701"')) $$,
  'PT422', 'VALIDATION_ERROR', 'exercício avulso não entra num resultado de prova completa');

-- Tâche 1 ainda não enviada com resultado parcial (precisa ser indeterminado).
select throws_ok($$ select api.save_exam_assessment(jsonb_set(jsonb_set(jsonb_set(jsonb_set((select payload from tpl),
    '{items,0}', '{"task_type":1,"assessment_id":null,"missing_reason":"not_submitted"}'),
    '{status}', '"partial"'), '{global_estimate,limitations}', '["Tâche 1 não enviada."]'),
    '{request_id}', '"00000000-0000-4000-8000-000000000702"')) $$,
  'PT422', 'VALIDATION_ERROR', 'tarefa não enviada com nota global: recusado');

-- Tâche 1 omitida sem o risco sinalizado.
select throws_ok($$ select api.save_exam_assessment(jsonb_set(jsonb_set(jsonb_set(jsonb_set((select payload from tpl),
    '{items,0}', '{"task_type":1,"assessment_id":null,"missing_reason":"omitted"}'),
    '{status}', '"partial"'), '{global_estimate,limitations}', '["Tâche 1 não realizada."]'),
    '{request_id}', '"00000000-0000-4000-8000-000000000703"')) $$,
  'PT422', 'VALIDATION_ERROR', 'tarefa omitida sem risco de A1 non atteint: recusado');
select is((select count(*)::int from app.exam_assessments), 0, 'nada gravado nas recusas');

-- Omitida com o risco sinalizado: aceito (estimativa comprometida, sem zerar).
select is(api.save_exam_assessment(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set((select payload from tpl),
    '{items,0}', '{"task_type":1,"assessment_id":null,"missing_reason":"omitted"}'),
    '{status}', '"partial"'), '{global_estimate,limitations}', '["Tâche 1 não realizada: estimativa comprometida."]'),
    '{compliance,risk_a1_not_attained}', '"risk"'), '{request_id}', '"00000000-0000-4000-8000-000000000704"')) ->> 'status',
  'saved', 'tarefa omitida com o risco sinalizado: aceito');

-- Prova completa com as três tarefas do modo completo.
select is(api.save_exam_assessment((select payload from tpl)) ->> 'status', 'saved', 'prova completa com as três tarefas: aceita');
select is((select count(*)::int from app.exam_assessment_items where assessment_id is not null), 5, 'linhas congeladas das duas gravações aceitas');

select * from finish();
rollback;
