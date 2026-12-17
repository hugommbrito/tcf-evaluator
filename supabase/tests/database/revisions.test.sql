-- TRK-03 — revisões e comparação: cadeia de versões, retratos das duas versões (texto, avaliação mais
-- recente, erros efetivos × estilo), alerta de metodologia diferente, cadeia inválida e isolamento.
-- Revisões concorrentes: tests/integration/revisions.test.ts. Dados 100% sintéticos.

begin;
create extension if not exists pgtap with schema extensions;

select plan(18);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000003a', 'trk03-a@example.test'),
  ('00000000-0000-4000-8000-00000000003b', 'trk03-b@example.test');
insert into app.assessment_methodologies (version, reference_set_id, digest) values
  ('0.0.0-test', 'sintetico', repeat('0', 64)), ('0.0.1-test', 'sintetico', repeat('1', 64))
  on conflict (version) do nothing;

insert into app.productions (id, user_id, task_type, prompt_text, prompt_origin) values
  ('12000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000003a', 2, 'Enunciado sintético.', 'original_training'),
  ('12000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000003a', 2, 'Outro enunciado.', 'original_training'),
  ('12000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000003b', 2, 'Enunciado de B.', 'original_training');
insert into app.production_versions (id, user_id, production_id, parent_version_id, version_no, original_text, submitted_at) values
  ('22000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000003a', '12000000-0000-4000-8000-0000000000a1', null, 1, 'Les marchés sont important.', now()),
  ('22000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000003a', '12000000-0000-4000-8000-0000000000a1', '22000000-0000-4000-8000-0000000000a1', 2, 'Les marchés sont importants.', now()),
  ('22000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-00000000003a', '12000000-0000-4000-8000-0000000000a1', '22000000-0000-4000-8000-0000000000a2', 3, 'Les marchés sont vraiment importants.', now()),
  ('22000000-0000-4000-8000-0000000000a4', '00000000-0000-4000-8000-00000000003a', '12000000-0000-4000-8000-0000000000a2', null, 1, 'Texte unique.', now()),
  ('22000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000003b', '12000000-0000-4000-8000-0000000000b1', null, 1, 'Texte de B.', now());
insert into app.assessments (id, user_id, version_id, methodology_version, schema_version, plugin_version,
  source_kind, mode, status, score, compliance, word_counts, created_at) values
  ('32000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000003a', '22000000-0000-4000-8000-0000000000a1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 8, '{}', '{"original":4}', '2026-12-01T10:00:00Z'),
  ('32000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000003a', '22000000-0000-4000-8000-0000000000a1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 9, '{}', '{"original":4}', '2026-12-02T10:00:00Z'),
  ('32000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-00000000003a', '22000000-0000-4000-8000-0000000000a3', '0.0.1-test', '0.1.0', '0.1.0', 'mcp', 'individual', 'complete', 12, '{}', '{"original":5}', '2026-12-05T10:00:00Z');
insert into app.identified_errors (user_id, assessment_id, ordinal, category_code, kind, span_start, span_end, original, correction, explanation) values
  ('00000000-0000-4000-8000-00000000003a', '32000000-0000-4000-8000-0000000000a2', 0, 'grammar_agreement', 'error', 17, 26, 'important', 'importants', 'Concordância.'),
  ('00000000-0000-4000-8000-00000000003a', '32000000-0000-4000-8000-0000000000a2', 1, 'grammar_agreement', 'error', 0, 3, 'Les', 'Les', 'Sintético.'),
  ('00000000-0000-4000-8000-00000000003a', '32000000-0000-4000-8000-0000000000a2', 2, 'lexicon', 'style', 4, 11, 'marchés', 'foires', 'Estilo.');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000003a","role":"authenticated"}', true);

create temp table c as select api.compare_revisions('12000000-0000-4000-8000-0000000000a1') as r;

select is((select jsonb_array_length(r -> 'versions') from c), 3, 'cadeia com as três versões');
select is((select r -> 'versions' -> 2 ->> 'parent_version_id' from c), '22000000-0000-4000-8000-0000000000a2', 'versão 3 é filha da 2');
select is((select r -> 'comparison' -> 'a' ->> 'version_no' from c), '1', 'padrão: primeira versão…');
select is((select r -> 'comparison' -> 'b' ->> 'version_no' from c), '3', '…contra a última');
select is((select r -> 'comparison' -> 'a' -> 'assessment' ->> 'assessment_id' from c), '32000000-0000-4000-8000-0000000000a2', 'avaliação mais recente da versão');
select is((select r -> 'comparison' -> 'a' -> 'assessment' -> 'errors_by_category' from c), '{"grammar_agreement": 2}'::jsonb, 'erros efetivos por categoria, sem estilo');
select is((select (r -> 'comparison' -> 'a' -> 'assessment' ->> 'style_count')::int from c), 1, 'estilo contado à parte');
select is((select r -> 'comparison' -> 'a' ->> 'original_text' from c), 'Les marchés sont important.', 'texto da versão como foi salvo');
select is((select (r -> 'comparison' ->> 'methodology_differs')::boolean from c), true, 'metodologias diferentes sinalizadas');
select is(
  api.compare_revisions('12000000-0000-4000-8000-0000000000a1', '22000000-0000-4000-8000-0000000000a1', '22000000-0000-4000-8000-0000000000a2') -> 'comparison' -> 'b' -> 'assessment',
  'null'::jsonb, 'versão sem avaliação: retrato sem avaliação, sem nota inventada'
);
select is(api.compare_revisions('12000000-0000-4000-8000-0000000000a2') -> 'comparison', 'null'::jsonb, 'produção com uma versão: nada a comparar');

select throws_ok($$ select api.compare_revisions('12000000-0000-4000-8000-0000000000a1', '22000000-0000-4000-8000-0000000000a1', '22000000-0000-4000-8000-0000000000a4') $$,
  'PT404', 'NOT_FOUND', 'versão de outra produção recusada');
select throws_ok($$ select api.compare_revisions('12000000-0000-4000-8000-0000000000a1', '22000000-0000-4000-8000-0000000000a1') $$,
  'PT422', 'VALIDATION_ERROR', 'só uma das versões: recusado');
select throws_ok($$ select api.compare_revisions('12000000-0000-4000-8000-0000000000a1', '22000000-0000-4000-8000-0000000000a1', '22000000-0000-4000-8000-0000000000a1') $$,
  'PT422', 'VALIDATION_ERROR', 'a mesma versão duas vezes: recusado');

-- Cadeia inválida na gravação: pai de outra produção do mesmo titular.
select lives_ok($$ select api.set_consent('storage', true, '0.1.0') $$, 'consentimento');
select throws_ok($$ select api.save_assessment(jsonb_build_object(
  'schema_version', '0.1.0', 'plugin_version', '0.1.0', 'methodology_version', '0.0.0-test',
  'request_id', '00000000-0000-4000-8000-0000000003c1', 'mode', 'individual', 'task_type', 2,
  'link', jsonb_build_object('kind', 'revision', 'production_id', '12000000-0000-4000-8000-0000000000a1',
                             'parent_version_id', '22000000-0000-4000-8000-0000000000a4'),
  'input', jsonb_build_object('prompt_text', 'Enunciado sintético.', 'prompt_origin', 'original_training',
                              'source_documents', '[]'::jsonb, 'original_text', 'Texte révisé.', 'part_boundaries', null),
  'assessment', jsonb_build_object('status', 'partial',
    'estimate', jsonb_build_object('score', null, 'range', null, 'cefr', null, 'nclc', null, 'nclc_range', null,
                                   'nclc_kind', 'conditional', 'limitations', jsonb_build_array('Sintético.')),
    'compliance', jsonb_build_object('items', '[]'::jsonb, 'risk_a1_not_attained', 'not_verifiable'),
    'word_counts', jsonb_build_object('original', 2, 'corrected', null, 'improved', null, 'original_parts', null),
    'criteria', '[]'::jsonb, 'sections', '[]'::jsonb, 'corrected', null, 'improved', null, 'errors', '[]'::jsonb,
    'references', '[]'::jsonb, 'model_label', null))) $$,
  'PT404', 'NOT_FOUND', 'revisão com pai de outra produção é recusada (cadeia inválida)');
select is((select count(*)::int from app.production_versions where production_id = '12000000-0000-4000-8000-0000000000a1'), 3, 'nenhuma versão criada pela cadeia inválida');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000003b","role":"authenticated"}', true);
select throws_ok($$ select api.compare_revisions('12000000-0000-4000-8000-0000000000a1') $$, 'PT404', 'NOT_FOUND', 'B não compara a produção de A');

select * from finish();
rollback;
