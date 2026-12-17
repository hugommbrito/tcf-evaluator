-- COR-03 — escala FEI × CECRL × NCLC no banco: as tabelas completas (0–20), a coerência da estimativa
-- e a recusa na gravação (inclusive pela Data API, sem o contrato do MCP). Dados sintéticos.

begin;
create extension if not exists pgtap with schema extensions;

select plan(22);

-- Tabelas (FEI p. 25; IRCC p. 2) ---------------------------------------------------------------------------
select is(
  (select array_agg(app.fei_cefr(s) order by s) from generate_series(0, 20) s),
  array['A1_non_atteint', 'A1', 'A2', 'A2', 'A2', 'A2', 'B1', 'B1', 'B1', 'B1', 'B2', 'B2', 'B2', 'B2',
        'C1', 'C1', 'C1', 'C1', 'C2', 'C2', 'C2'],
  'grade da FEI de 0 a 20'
);
select is(
  (select array_agg(coalesce(app.ircc_nclc(s), 0) order by s) from generate_series(0, 20) s),
  array[0, 0, 0, 0, 4, 4, 5, 6, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 10, 10, 10],
  'tabela do IRCC de 0 a 20 (0 = sem equivalência)'
);
select is(app.ircc_nclc(3), null, '0–3 sem NCLC (sem extrapolação)');
select is(app.fei_cefr(21), null, 'nota fora de 0–20 não tem nível');

-- Coerência -------------------------------------------------------------------------------------------------
select is(app.estimate_issue('{"score":12,"range":null,"cefr":"B2","nclc":8,"nclc_range":null}'), null, 'nota 12, B2, NCLC 8: coerente');
select is(app.estimate_issue('{"score":12,"range":null,"cefr":null,"nclc":null,"nclc_range":null}'), null, 'nível e NCLC não informados: aceito');
select is(app.estimate_issue('{"score":12,"range":null,"cefr":"unknown","nclc":null,"nclc_range":null}'), null, 'nível desconhecido: aceito');
select is(app.estimate_issue('{"score":null,"range":{"min":11,"max":12},"cefr":"B2","nclc":null,"nclc_range":{"min":7,"max":8}}'), null, 'faixa 11–12 com NCLC 7–8: coerente (PED-14)');
select is(app.estimate_issue('{"score":null,"range":{"min":10,"max":11},"cefr":null,"nclc":7,"nclc_range":null}'), null, 'faixa numa só categoria com ponto: coerente');
select is(app.estimate_issue('{"score":null,"range":null,"cefr":"B1","nclc":null,"nclc_range":null}'), null, 'só o nível observado: aceito');
select matches(app.estimate_issue('{"score":12,"range":null,"cefr":"B1","nclc":8,"nclc_range":null}'), 'grade da FEI: B2', 'nota 12 com B1: incoerente');
select matches(app.estimate_issue('{"score":12,"range":null,"cefr":null,"nclc":7,"nclc_range":null}'), 'tabela do IRCC: 8', 'nota 12 com NCLC 7: incoerente');
select matches(app.estimate_issue('{"score":null,"range":{"min":11,"max":12},"cefr":null,"nclc":8,"nclc_range":null}'), 'faixa 7–8', 'faixa que cruza categorias com ponto: incoerente');
select matches(app.estimate_issue('{"score":3,"range":null,"cefr":null,"nclc":4,"nclc_range":null}'), 'sem equivalência', 'nota 3 com NCLC: incoerente');
select matches(app.estimate_issue('{"score":null,"range":null,"cefr":null,"nclc":7,"nclc_range":null}'), 'sem nota nem faixa', 'NCLC sem nota nem faixa: incoerente');
select matches(app.estimate_issue('{"score":null,"range":{"min":9,"max":10},"cefr":"C1","nclc":null,"nclc_range":null}'), 'fora da faixa', 'nível fora da faixa: incoerente');

-- Gravação -----------------------------------------------------------------------------------------------------
insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000c3', 'cor03-a@example.test');
insert into app.assessment_methodologies (version, reference_set_id, digest)
values ('0.0.0-test', 'sintetico', repeat('0', 64)) on conflict (version) do nothing;

create temp table tpl (name text primary key, payload jsonb not null);
insert into tpl values ('ok', $json$
{"schema_version":"0.1.0","plugin_version":"0.1.0","methodology_version":"0.0.0-test",
 "request_id":"00000000-0000-4000-8000-0000000000c1","mode":"individual","task_type":1,"link":{"kind":"new"},
 "input":{"prompt_text":"Enunciado sintético.","prompt_origin":"original_training","source_documents":[],
          "original_text":"Texte synthétique de test.","part_boundaries":null},
 "assessment":{"status":"partial",
   "estimate":{"score":12,"range":null,"cefr":"B2","nclc":8,"nclc_range":null,"nclc_kind":"conditional","limitations":["Exemplo sintético."]},
   "compliance":{"items":[],"risk_a1_not_attained":"not_verifiable"},
   "word_counts":{"original":4,"corrected":null,"improved":null,"original_parts":null},
   "criteria":[],"sections":[],"corrected":null,"improved":null,"errors":[],"references":[],"model_label":null}}
$json$);
insert into tpl select 'cefr', jsonb_set(jsonb_set(payload, '{assessment,estimate,cefr}', '"B1"'), '{request_id}', '"00000000-0000-4000-8000-0000000000c2"') from tpl where name = 'ok';
insert into tpl select 'nclc_point', jsonb_set(jsonb_set(jsonb_set(payload, '{assessment,estimate,score}', 'null'),
  '{assessment,estimate,range}', '{"min":11,"max":12}'), '{request_id}', '"00000000-0000-4000-8000-0000000000c3"') from tpl where name = 'ok';
insert into tpl select 'exam', $json$
{"schema_version":"0.1.0","plugin_version":"0.1.0","methodology_version":"0.0.0-test",
 "request_id":"00000000-0000-4000-8000-0000000000c4","session_id":null,
 "items":[{"task_type":1,"assessment_id":null,"missing_reason":"not_submitted"},
          {"task_type":2,"assessment_id":null,"missing_reason":"not_submitted"},
          {"task_type":3,"assessment_id":null,"missing_reason":"not_submitted"}],
 "status":"partial",
 "global_estimate":{"score":null,"range":null,"cefr":null,"nclc":9,"nclc_range":null,"nclc_kind":"global_estimate","limitations":["Sintético."]},
 "compliance":{"items":[],"risk_a1_not_attained":"not_verifiable"},"summary_md":"Resumo sintético.","references":[],"model_label":null}
$json$;
grant select on tpl to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c3","role":"authenticated"}', true);
select lives_ok($$ select api.set_consent('storage', true, '0.1.0') $$, 'consentimento de armazenamento');

select throws_ok($$ select api.save_assessment((select payload from tpl where name = 'cefr')) $$,
  'PT422', 'VALIDATION_ERROR', 'gravação com nível incoerente é recusada');
select throws_ok($$ select api.save_assessment((select payload from tpl where name = 'nclc_point')) $$,
  'PT422', 'VALIDATION_ERROR', 'gravação com ponto de NCLC em faixa que cruza categorias é recusada');
select throws_ok($$ select api.save_exam_assessment((select payload from tpl where name = 'exam')) $$,
  'PT422', 'VALIDATION_ERROR', 'resultado global com NCLC sem nota nem faixa é recusado');
select is((select count(*)::int from app.assessments), 0, 'nada gravado nas recusas');
select is(api.save_assessment((select payload from tpl where name = 'ok')) ->> 'status', 'saved', 'estimativa coerente é gravada');

select * from finish();
rollback;
