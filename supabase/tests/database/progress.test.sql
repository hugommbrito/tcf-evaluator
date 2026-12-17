-- TRK-02 — séries de progresso: política de versões (primeira, última, todas), séries separadas de
-- tarefas e EE global, filtros, lacunas sem nota inventada e isolamento. Dados 100% sintéticos.

begin;
create extension if not exists pgtap with schema extensions;

select plan(20);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000002a', 'trk02-a@example.test'),
  ('00000000-0000-4000-8000-00000000002b', 'trk02-b@example.test');
insert into app.assessment_methodologies (version, reference_set_id, digest)
values ('0.0.0-test', 'sintetico', repeat('0', 64)) on conflict (version) do nothing;

-- A: produção P1 (Tâche 1) com versão 1 (duas avaliações) e versão 2 (uma); P2 (Tâche 1) com uma
-- avaliação indeterminada; P3 (Tâche 2) com faixa. B: uma avaliação. Um resultado global de A.
insert into app.productions (id, user_id, task_type, prompt_origin) values
  ('11000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000002a', 1, 'user_provided'),
  ('11000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000002a', 1, 'user_provided'),
  ('11000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-00000000002a', 2, 'user_provided'),
  ('11000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000002b', 1, 'user_provided');
insert into app.production_versions (id, user_id, production_id, parent_version_id, version_no, original_text, submitted_at) values
  ('21000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000002a', '11000000-0000-4000-8000-0000000000a1', null, 1, 'Texte P1 v1.', now()),
  ('21000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000002a', '11000000-0000-4000-8000-0000000000a1', '21000000-0000-4000-8000-0000000000a1', 2, 'Texte P1 v2.', now()),
  ('21000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-00000000002a', '11000000-0000-4000-8000-0000000000a2', null, 1, 'Texte P2.', now()),
  ('21000000-0000-4000-8000-0000000000a4', '00000000-0000-4000-8000-00000000002a', '11000000-0000-4000-8000-0000000000a3', null, 1, 'Texte P3.', now()),
  ('21000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000002b', '11000000-0000-4000-8000-0000000000b1', null, 1, 'Texte B.', now());
insert into app.assessments (id, user_id, version_id, methodology_version, schema_version, plugin_version,
  source_kind, mode, status, score, score_min, score_max, limitations, compliance, word_counts, created_at) values
  ('31000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000002a', '21000000-0000-4000-8000-0000000000a1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 8, null, null, '[]', '{}', '{}', '2026-12-01T10:00:00Z'),
  ('31000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000002a', '21000000-0000-4000-8000-0000000000a1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 9, null, null, '[]', '{}', '{}', '2026-12-02T10:00:00Z'),
  ('31000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-00000000002a', '21000000-0000-4000-8000-0000000000a2', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 11, null, null, '[]', '{}', '{}', '2026-12-05T10:00:00Z'),
  ('31000000-0000-4000-8000-0000000000a4', '00000000-0000-4000-8000-00000000002a', '21000000-0000-4000-8000-0000000000a3', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'partial', null, null, null, '["Sem enunciado."]', '{}', '{}', '2026-12-03T10:00:00Z'),
  ('31000000-0000-4000-8000-0000000000a5', '00000000-0000-4000-8000-00000000002a', '21000000-0000-4000-8000-0000000000a4', '0.0.0-test', '0.1.0', '0.1.0', 'manual_import', 'individual', 'partial', null, 10, 12, '["Faixa."]', '{}', '{}', '2026-12-04T10:00:00Z'),
  ('31000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000002b', '21000000-0000-4000-8000-0000000000b1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 15, null, null, '[]', '{}', '{}', '2026-12-04T10:00:00Z');
insert into app.exam_sessions (id, user_id, mode, status, started_at, submitted_at) values
  ('41000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000002a', 'untimed', 'submitted', now(), now());
insert into app.exam_assessments (id, user_id, session_id, methodology_version, schema_version, plugin_version,
  source_kind, status, global_score, limitations, compliance, summary_md, created_at) values
  ('51000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000002a', '41000000-0000-4000-8000-0000000000a1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'complete', 10, '[]', '{}', 'Resumo sintético.', '2026-12-06T10:00:00Z');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000002a","role":"authenticated"}', true);

create temp view t1 as
  select x from jsonb_array_elements(api.get_progress() -> 'task_series') s, jsonb_array_elements(s -> 'points') x
  where (s ->> 'task_type') = '1';

select is(jsonb_array_length(api.get_progress() -> 'task_series'), 3, 'uma série por tarefa');
select is((select count(*)::int from t1), 2, 'padrão "first": uma avaliação por produção da Tâche 1');
select is(
  (select array_agg(x ->> 'assessment_id' order by x ->> 'created_at')::text from t1),
  '{31000000-0000-4000-8000-0000000000a1,31000000-0000-4000-8000-0000000000a4}',
  'primeira avaliação de cada produção, em ordem cronológica'
);
select is(
  (select array_agg(x ->> 'assessment_id' order by x ->> 'created_at')::text
   from jsonb_array_elements(api.get_progress('{"versions":"latest","task_type":1}') -> 'task_series' -> 0 -> 'points') x),
  '{31000000-0000-4000-8000-0000000000a4,31000000-0000-4000-8000-0000000000a3}',
  '"latest": avaliação mais recente da última versão de cada produção'
);
select is(jsonb_array_length(api.get_progress('{"versions":"all","task_type":1}') -> 'task_series' -> 0 -> 'points'), 4,
  '"all": todas as avaliações');
select is(jsonb_array_length(api.get_progress('{"task_type":2}') -> 'task_series'), 1, 'filtro de tarefa devolve só a série pedida');

-- Lacunas e faixas
select is((select x -> 'score' from t1 where x ->> 'assessment_id' = '31000000-0000-4000-8000-0000000000a4'), 'null'::jsonb, 'indeterminada sem nota inventada');
select is((select (x ->> 'indeterminate')::boolean from t1 where x ->> 'assessment_id' = '31000000-0000-4000-8000-0000000000a4'), true, 'indeterminada marcada como lacuna');
select is((api.get_progress() -> 'task_series' -> 0 ->> 'scored_count')::int, 1, 'scored_count não conta lacuna');
select is(api.get_progress('{"task_type":2}') -> 'task_series' -> 0 -> 'points' -> 0 -> 'score_range', '{"min": 10, "max": 12}'::jsonb, 'faixa sai como faixa, sem ponto médio');
select is(api.get_progress('{"task_type":2}') -> 'task_series' -> 0 -> 'points' -> 0 -> 'score', 'null'::jsonb, 'faixa sem nota pontual');

-- Período (depois da política de versões)
select is(jsonb_array_length(api.get_progress('{"task_type":1,"from":"2026-12-02T00:00:00Z"}') -> 'task_series' -> 0 -> 'points'), 1,
  'período filtra depois da política: a "primeira" de P1 continua sendo a de 01/12 (fora do período)');

-- EE global separada
select is((api.get_progress() -> 'global_series' ->> 'count')::int, 1, 'série global própria');
select is(api.get_progress() -> 'global_series' -> 'points' -> 0 ->> 'score', '10', 'nota global na série global');
select ok(not exists (select 1 from t1 where x ->> 'assessment_id' like '51%'), 'resultado global não entra na série de tarefas');
select is(api.get_progress() -> 'methodology_versions', '["0.0.0-test"]'::jsonb, 'metodologias usadas visíveis');

-- Validação
select throws_ok($$ select api.get_progress('{"user_id":"00000000-0000-4000-8000-00000000002b"}') $$, 'PT422', 'VALIDATION_ERROR', 'filtro de titular recusado');
select throws_ok($$ select api.get_progress('{"versions":"best"}') $$, 'PT422', 'VALIDATION_ERROR', 'política de versões desconhecida recusada');

-- B vê só o próprio
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000002b","role":"authenticated"}', true);
select is((api.get_progress() -> 'task_series' -> 0 ->> 'count')::int, 1, 'B vê só a própria avaliação');
select is((api.get_progress() -> 'global_series' ->> 'count')::int, 0, 'B não vê o resultado global de A');

select * from finish();
rollback;
