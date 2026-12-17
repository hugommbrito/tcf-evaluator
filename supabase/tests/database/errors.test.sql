-- TRK-04 — padrões de erro: categorias estáveis, erro × estilo, taxa por 100 palavras com denominador,
-- etiquetas secundárias sem dupla contagem, política de versões, exemplos próprios, denominador zero,
-- sem dados e isolamento. Dados 100% sintéticos.

begin;
create extension if not exists pgtap with schema extensions;

select plan(20);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000004a', 'trk04-a@example.test'),
  ('00000000-0000-4000-8000-00000000004b', 'trk04-b@example.test'),
  ('00000000-0000-4000-8000-00000000004c', 'trk04-c@example.test');
insert into app.assessment_methodologies (version, reference_set_id, digest)
values ('0.0.0-test', 'sintetico', repeat('0', 64)) on conflict (version) do nothing;

insert into app.productions (id, user_id, task_type, prompt_origin) values
  ('14000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000004a', 1, 'user_provided'),
  ('14000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000004a', 2, 'user_provided'),
  ('14000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000004b', 1, 'user_provided');
insert into app.production_versions (id, user_id, production_id, version_no, original_text, submitted_at) values
  ('24000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000004a', '14000000-0000-4000-8000-0000000000a1', 1, 'Texte A1.', now()),
  ('24000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000004a', '14000000-0000-4000-8000-0000000000a2', 1, 'Texte A2.', now()),
  ('24000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000004b', '14000000-0000-4000-8000-0000000000b1', 1, 'Texte B1.', now());
-- a1: primeira de P1 (50 palavras); a2: reavaliação do mesmo texto (50); a3: P2 (100). b1: sem contagem.
insert into app.assessments (id, user_id, version_id, methodology_version, schema_version, plugin_version,
  source_kind, mode, status, score, compliance, word_counts, created_at) values
  ('34000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000004a', '24000000-0000-4000-8000-0000000000a1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 8, '{}', '{"original":50}', '2026-11-20T10:00:00Z'),
  ('34000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000004a', '24000000-0000-4000-8000-0000000000a1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 9, '{}', '{"original":50}', '2026-12-02T10:00:00Z'),
  ('34000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-00000000004a', '24000000-0000-4000-8000-0000000000a2', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 11, '{}', '{"original":100}', '2026-12-05T10:00:00Z'),
  ('34000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000004b', '24000000-0000-4000-8000-0000000000b1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 9, '{}', '{}', '2026-12-05T10:00:00Z');
insert into app.identified_errors (user_id, assessment_id, ordinal, category_code, kind, span_start, span_end, original, correction, explanation, secondary_tags) values
  ('00000000-0000-4000-8000-00000000004a', '34000000-0000-4000-8000-0000000000a1', 0, 'grammar_agreement', 'error', 0, 5, 'Texte', 'Textes', 'Concordância sintética.', '{}'),
  ('00000000-0000-4000-8000-00000000004a', '34000000-0000-4000-8000-0000000000a1', 1, 'grammar_agreement', 'error', 6, 8, 'A1', 'A1', 'Concordância sintética 2.', '{}'),
  ('00000000-0000-4000-8000-00000000004a', '34000000-0000-4000-8000-0000000000a1', 2, 'lexicon', 'style', 0, 5, 'Texte', 'Écrit', 'Estilo, não erro.', '{}'),
  ('00000000-0000-4000-8000-00000000004a', '34000000-0000-4000-8000-0000000000a2', 0, 'grammar_agreement', 'error', 0, 5, 'Texte', 'Textes', 'Reavaliação.', '{}'),
  ('00000000-0000-4000-8000-00000000004a', '34000000-0000-4000-8000-0000000000a3', 0, 'spelling', 'error', 0, 5, 'Texte', 'Texte', 'Ortografia sintética.', '{grammar_agreement}'),
  ('00000000-0000-4000-8000-00000000004b', '34000000-0000-4000-8000-0000000000b1', 0, 'syntax', 'error', 0, 5, 'Texte', 'Texte', 'Erro de B.', '{}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000004a","role":"authenticated"}', true);

create temp table r as select api.get_error_patterns() as j;
create temp view cat as select x from r, jsonb_array_elements(j -> 'categories') x;

select is((select jsonb_array_length(j -> 'categories') from r), 10, 'as 10 categorias estáveis, sempre');
select is((select array_agg(x ->> 'category_code')::text from cat), '{spelling,grammar_agreement,verb_tense_mood,preposition,pronoun,syntax,lexicon,cohesion,register,other}', 'na ordem do contrato');
select is((select (j ->> 'assessments')::int from r), 2, 'padrão first: a reavaliação não duplica (amostra de 2)');
select is((select (j ->> 'words')::int from r), 150, 'denominador: palavras dos originais considerados');
select is((select (j -> 'totals' ->> 'errors')::int from r), 3, 'erros efetivos: 2 de concordância + 1 de ortografia');
select is((select (j -> 'totals' ->> 'style')::int from r), 1, 'estilo à parte, fora dos erros');
select is((select (j -> 'totals' ->> 'per_100_words')::numeric from r), 2.00, 'taxa: 100 × 3 ÷ 150 = 2,00');
select is((select (x ->> 'per_100_words')::numeric from cat where x ->> 'category_code' = 'grammar_agreement'), 1.33, 'taxa por categoria');
select is((select (x ->> 'as_secondary')::int from cat where x ->> 'category_code' = 'grammar_agreement'), 1, 'etiqueta secundária contada à parte…');
select is((select (x ->> 'errors')::int from cat where x ->> 'category_code' = 'grammar_agreement'), 2, '…sem dupla contagem na categoria principal');
select is((select jsonb_array_length(x -> 'examples') from cat where x ->> 'category_code' = 'grammar_agreement'), 2, 'exemplos próprios');
select is((api.get_error_patterns('{"versions":"all"}') -> 'totals' ->> 'errors')::int, 4, '"all" inclui a reavaliação');
select is((api.get_error_patterns('{"category":"spelling"}') -> 'totals' ->> 'errors')::int, 1, 'filtro de categoria');
select is(jsonb_array_length(api.get_error_patterns('{"examples":0}') -> 'categories' -> 1 -> 'examples'), 0, 'sem exemplos quando pedido');
select is(jsonb_array_length(api.get_error_patterns() -> 'by_month'), 2, 'tendência mensal (novembro e dezembro)');
select throws_ok($$ select api.get_error_patterns('{"category":"tone"}') $$, 'PT422', 'VALIDATION_ERROR', 'categoria desconhecida recusada');
select throws_ok($$ select api.get_error_patterns('{"user_id":"00000000-0000-4000-8000-00000000004b"}') $$, 'PT422', 'VALIDATION_ERROR', 'filtro de titular recusado');

-- B: avaliação sem contagem de palavras → denominador zero, taxa nula (não infinita nem zero).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000004b","role":"authenticated"}', true);
select is(api.get_error_patterns() -> 'totals', '{"errors": 1, "style": 0, "per_100_words": null}'::jsonb, 'denominador zero: taxa nula, erros contados (e só os de B)');

-- C: sem dados.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000004c","role":"authenticated"}', true);
select is((api.get_error_patterns() ->> 'assessments')::int, 0, 'sem dados: amostra zero');
select is(api.get_error_patterns() -> 'totals' -> 'per_100_words', 'null'::jsonb, 'sem dados: sem taxa');

select * from finish();
rollback;
