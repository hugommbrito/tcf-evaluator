-- TRK-05 — meta NCLC e distância: limiar pela tabela do IRCC, nunca presumir meta, distância só a partir
-- da EE global completa com nota ou faixa, faixa que contém o limiar sem ponto médio, dias até a prova.
-- Dados 100% sintéticos.

begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

select is(
  (select array_agg(app.nclc_threshold(n) order by n) from generate_series(4, 10) n),
  array[4, 6, 7, 10, 12, 14, 16],
  'limiar inferior de cada NCLC (IRCC): 4→4, 5→6, 6→7, 7→10, 8→12, 9→14, 10→16'
);

insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000005a', 'trk05-a@example.test');
insert into app.assessment_methodologies (version, reference_set_id, digest)
values ('0.0.0-test', 'sintetico', repeat('0', 64)) on conflict (version) do nothing;
insert into app.exam_sessions (id, user_id, mode, status, started_at, submitted_at) values
  ('45000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000005a', 'untimed', 'submitted', now(), now());

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000005a","role":"authenticated"}', true);

select is(api.get_progress() -> 'target' ->> 'status', 'no_target', 'sem meta definida: não presume NCLC 7');
select is(api.get_progress() -> 'target' -> 'target_nclc', 'null'::jsonb, 'meta nula');

select lives_ok($$ select api.update_profile('{"target_nclc": 8, "exam_date": "2027-03-15"}') $$, 'define meta 8 e data');
select is((api.get_progress() -> 'target' ->> 'threshold_score')::int, 12, 'limiar da meta 8: 12/20');
select is(api.get_progress() -> 'target' ->> 'status', 'no_global', 'sem prova completa avaliada: meta não aferida globalmente');
select ok((api.get_progress() -> 'target' ->> 'days_until_exam')::int is not null, 'dias até a prova calculados');

-- Resultado global parcial: não projeta distância.
reset role;
insert into app.exam_assessments (id, user_id, session_id, methodology_version, schema_version, plugin_version,
  source_kind, status, global_score, limitations, compliance, summary_md, created_at) values
  ('55000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000005a', '45000000-0000-4000-8000-0000000000a1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'partial', 10, '["Tâche 3 ausente."]', '{}', 'Resumo.', '2026-12-01T10:00:00Z');
set local role authenticated;
select is(api.get_progress() -> 'target' ->> 'status', 'not_defensible', 'EE global parcial: sem distância');
select is(api.get_progress() -> 'target' -> 'distance', 'null'::jsonb, 'nenhuma distância inventada');

-- Completa com nota 10 (meta 8 → limiar 12): faltam 2 pontos.
reset role;
insert into app.exam_assessments (id, user_id, session_id, methodology_version, schema_version, plugin_version,
  source_kind, status, global_score, limitations, compliance, summary_md, created_at) values
  ('55000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-00000000005a', '45000000-0000-4000-8000-0000000000a1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'complete', 10, '[]', '{}', 'Resumo.', '2026-12-02T10:00:00Z');
set local role authenticated;
select is(api.get_progress() -> 'target' ->> 'status', 'below', 'abaixo da meta');
select is(api.get_progress() -> 'target' -> 'distance', '{"min": 2, "max": 2}'::jsonb, 'distância de 2 pontos até o limiar');
select is(api.get_progress() -> 'target' -> 'latest_global' ->> 'methodology_version', '0.0.0-test', 'metodologia da EE global visível');

-- Faixa 11–13 contém o limiar 12: incerta, sem ponto médio.
reset role;
insert into app.exam_assessments (id, user_id, session_id, methodology_version, schema_version, plugin_version,
  source_kind, status, global_score_min, global_score_max, limitations, compliance, summary_md, created_at) values
  ('55000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-00000000005a', '45000000-0000-4000-8000-0000000000a1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'complete', 11, 13, '[]', '{}', 'Resumo.', '2026-12-03T10:00:00Z');
set local role authenticated;
select is(api.get_progress() -> 'target' ->> 'status', 'uncertain', 'faixa que contém o limiar: incerta');

-- Completa com nota 14: meta atingida.
reset role;
insert into app.exam_assessments (id, user_id, session_id, methodology_version, schema_version, plugin_version,
  source_kind, status, global_score, limitations, compliance, summary_md, created_at) values
  ('55000000-0000-4000-8000-0000000000a4', '00000000-0000-4000-8000-00000000005a', '45000000-0000-4000-8000-0000000000a1', '0.0.0-test', '0.1.0', '0.1.0', 'mcp', 'complete', 14, '[]', '{}', 'Resumo.', '2026-12-04T10:00:00Z');
set local role authenticated;
select is(api.get_progress() -> 'target' ->> 'status', 'reached', 'meta atingida na estimativa');

-- Remover a meta volta a "sem meta".
select lives_ok($$ select api.update_profile('{"target_nclc": null}') $$, 'remove a meta');
select is(api.get_progress() -> 'target' ->> 'status', 'no_target', 'sem meta de novo');

select * from finish();
rollback;
