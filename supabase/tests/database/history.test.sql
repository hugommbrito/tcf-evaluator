-- BE-07 — leitura do histórico: cursor estável, paginação com empate de data, filtros, limites e
-- isolamento. Dados 100% sintéticos; transação desfeita no fim.

begin;
create extension if not exists pgtap with schema extensions;

select plan(18);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'be07-a@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'be07-b@example.test');
insert into app.assessment_methodologies (version, reference_set_id, digest)
values ('0.0.0-test', 'sintetico', repeat('0', 64)) on conflict (version) do nothing;

insert into app.productions (id, user_id, task_type, prompt_origin) values
  ('10000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', 1, 'user_provided'),
  ('10000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000000a', 2, 'user_provided'),
  ('10000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000b', 1, 'user_provided');
insert into app.production_versions (id, user_id, production_id, version_no, original_text, submitted_at) values
  ('20000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000a1', 1, 'Texte A1.', now()),
  ('20000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-0000000000a2', 1, 'Texte A2.', now()),
  ('20000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-0000000000b1', 1, 'Texte B1.', now());
-- Três avaliações de A, duas com a mesma data (desempate pelo id), e uma de B.
insert into app.assessments (id, user_id, version_id, methodology_version, schema_version, plugin_version,
  source_kind, mode, status, score, compliance, word_counts, created_at) values
  ('30000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-0000000000a1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 10, '{}', '{}', '2026-12-10T10:00:00Z'),
  ('30000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-0000000000a2', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 12, '{}', '{}', '2026-12-12T10:00:00Z'),
  ('30000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-0000000000a2', '0.0.0-test', '0.1.0', '0.1.0', 'manual_import', 'complete', 'complete', 13, '{}', '{}', '2026-12-12T10:00:00Z'),
  ('30000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000b', '20000000-0000-4000-8000-0000000000b1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 9, '{}', '{}', '2026-12-13T10:00:00Z');

-- Cursor --------------------------------------------------------------------------------------------------
select is(
  (select row(c.created_at, c.id)::text from app.decode_cursor(app.encode_cursor('2026-12-12T10:00:00.123456Z', '30000000-0000-4000-8000-0000000000a2')) c),
  row('2026-12-12T10:00:00.123456Z'::timestamptz, '30000000-0000-4000-8000-0000000000a2'::uuid)::text,
  'cursor ida e volta preserva microssegundos e id'
);
select ok(app.encode_cursor(now(), gen_random_uuid()) ~ '^[A-Za-z0-9_-]+$', 'cursor é base64url sem padding');
select throws_ok($$ select * from app.decode_cursor('nao-e-cursor') $$, 'PT422', 'VALIDATION_ERROR', 'cursor adulterado recusado');
select throws_ok($$ select * from app.decode_cursor('a+b/c=') $$, 'PT422', 'VALIDATION_ERROR', 'cursor fora do alfabeto recusado');

-- A lista e pagina -----------------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

select is(jsonb_array_length(api.list_assessments() -> 'items'), 3, 'A lista as próprias três avaliações');
select is(
  (select array_agg(x ->> 'assessment_id' order by ord)::text
   from jsonb_array_elements(api.list_assessments() -> 'items') with ordinality as t(x, ord)),
  '{30000000-0000-4000-8000-0000000000a3,30000000-0000-4000-8000-0000000000a2,30000000-0000-4000-8000-0000000000a1}',
  'mais recente primeiro; empate de data desempata pelo id'
);
select is(jsonb_array_length(api.list_assessments('{"limit": 2}') -> 'items'), 2, 'página de 2');
select isnt(api.list_assessments('{"limit": 2}') ->> 'next_cursor', null, 'página cheia traz cursor');
select is(
  api.list_assessments(jsonb_build_object('limit', 2, 'cursor', api.list_assessments('{"limit": 2}') ->> 'next_cursor')) -> 'items' -> 0 ->> 'assessment_id',
  '30000000-0000-4000-8000-0000000000a1', 'a segunda página continua sem repetir nem pular (empate incluído)'
);
select is(
  api.list_assessments(jsonb_build_object('limit', 2, 'cursor', api.list_assessments('{"limit": 2}') ->> 'next_cursor')) -> 'next_cursor',
  'null'::jsonb, 'última página sem cursor'
);
select is(jsonb_array_length(api.list_assessments('{"task_type": 1}') -> 'items'), 1, 'filtro por tarefa');
select is(jsonb_array_length(api.list_assessments('{"mode": "complete"}') -> 'items'), 1, 'filtro por modo');
select is(jsonb_array_length(api.list_assessments('{"from": "2026-12-11T00:00:00Z"}') -> 'items'), 2, 'filtro por data');
select ok(api.list_assessments() -> 'items' -> 0 ? 'score' and not (api.list_assessments()::text ~ 'Texte A'),
  'listagem sem textos');
select throws_ok($$ select api.list_assessments('{"limit": 51}') $$, 'PT422', 'VALIDATION_ERROR', 'página acima de 50 recusada');
select throws_ok($$ select api.list_assessments('{"user_id": "00000000-0000-4000-8000-00000000000b"}') $$,
  'PT422', 'VALIDATION_ERROR', 'filtro desconhecido (inclusive titular) recusado');

-- B não alcança A ------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
select is(
  (select array_agg(x ->> 'assessment_id')::text from jsonb_array_elements(api.list_assessments() -> 'items') x),
  '{30000000-0000-4000-8000-0000000000b1}', 'B lista só a própria avaliação'
);
select throws_ok($$ select api.get_assessment('30000000-0000-4000-8000-0000000000a1') $$,
  'PT404', 'NOT_FOUND', 'B não abre a avaliação de A pelo id');

select * from finish();
rollback;
