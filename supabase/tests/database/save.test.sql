-- BE-06 — gravação transacional e idempotente no banco: consentimento dentro da transação, tudo ou
-- nada, recibo, origem pelo token, trechos em UTF-16 e isolamento. Concorrência e resposta perdida
-- são testadas na integração (tests/integration/save.test.ts). Dados 100% sintéticos.

begin;
create extension if not exists pgtap with schema extensions;

select plan(31);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'be06-a@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'be06-b@example.test');
insert into app.assessment_methodologies (version, reference_set_id, digest)
values ('0.0.0-test', 'sintetico', repeat('0', 64)) on conflict (version) do nothing;

-- Payload sintético: texto com emoji (par substituto em UTF-16) antes de "sœur".
create temp table tpl (name text primary key, payload jsonb not null);
insert into tpl values ('base', $json$
{"schema_version":"0.1.0","plugin_version":"0.1.0","methodology_version":"0.0.0-test",
 "request_id":"00000000-0000-4000-8000-0000000000a1","mode":"individual","task_type":2,"link":{"kind":"new"},
 "input":{"prompt_text":"Enunciado sintético.","prompt_origin":"original_training","source_documents":[],
          "original_text":"Je suis allé au marché avec 🚦 ma sœur.","part_boundaries":null},
 "assessment":{"status":"partial",
   "estimate":{"score":null,"range":{"min":10,"max":12},"cefr":null,"nclc":null,"nclc_range":null,"nclc_kind":"conditional","limitations":["Exemplo sintético."]},
   "compliance":{"items":[],"risk_a1_not_attained":"not_verifiable"},
   "word_counts":{"original":8,"corrected":null,"improved":null,"original_parts":null},
   "criteria":[],"sections":[],"corrected":null,"improved":null,
   "errors":[
     {"category_code":"register","kind":"style","span":{"start":28,"end":30},"original":"🚦","correction":null,"explanation":"Emoji fora do registro.","rule_reference":null,"secondary_tags":[]},
     {"category_code":"spelling","kind":"error","span":{"start":34,"end":38},"original":"sœur","correction":"sœur","explanation":"Exemplo de ancoragem depois do emoji.","rule_reference":null,"secondary_tags":["other"]}],
   "references":[],"model_label":null}}
$json$);
grant select on tpl to authenticated;

-- Fatia UTF-16 -----------------------------------------------------------------------------------------
select is(app.utf16_slice('Je suis allé au marché avec 🚦 ma sœur.', 28, 30), '🚦', 'emoji ocupa duas unidades UTF-16');
select is(app.utf16_slice('Je suis allé au marché avec 🚦 ma sœur.', 34, 38), 'sœur', 'trecho depois do emoji em UTF-16');
select is(app.utf16_slice('Je suis allé au marché avec 🚦 ma sœur.', 29, 30), null, 'índice no meio do par substituto: sem trecho');
select is(app.utf16_slice('Texte simple', 0, 5), 'Texte', 'texto sem emoji usa o caminho rápido');
select is(app.utf16_slice('Texte', 3, 9), null, 'fim além do texto: sem trecho');

-- A, sessão própria (portal) ------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

select throws_ok($$ select api.save_assessment((select payload from tpl where name = 'base')) $$,
  'PT403', 'CONSENT_REQUIRED', 'sem consentimento de armazenamento, nada é salvo');
select is((select count(*)::int from app.productions), 0, 'nada gravado sem consentimento');

select lives_ok($$ select api.set_consent('storage', true, '0.1.0') $$, 'A concede armazenamento');

select is(api.save_assessment((select payload from tpl where name = 'base')) ->> 'status', 'saved', 'primeira gravação: saved');
select is((select count(*)::int from app.identified_errors), 2, 'dois erros ancorados gravados');
select is((select source_kind from app.assessments), 'manual_import', 'sessão própria grava origem manual_import (ADR-16)');
select is(
  api.save_assessment((select payload from tpl where name = 'base')) -> 'result',
  (select result from app.operation_receipts), 'repetição devolve o mesmo recibo'
);
select is(api.save_assessment((select payload from tpl where name = 'base')) ->> 'status', 'already_saved', 'repetição: already_saved');
select is((select count(*)::int from app.assessments), 1, 'repetição não duplica');
select throws_ok(
  $$ select api.save_assessment(jsonb_set((select payload from tpl where name = 'base'), '{assessment,estimate,range,max}', '13')) $$,
  'PT409', 'IDEMPOTENCY_CONFLICT', 'mesmo request_id com outro conteúdo: conflito'
);

-- Tudo ou nada: o segundo erro desancorado desfaz produção, versão e avaliação da mesma chamada.
select throws_ok(
  $$ select api.save_assessment(jsonb_set(jsonb_set((select payload from tpl where name = 'base'),
       '{request_id}', '"00000000-0000-4000-8000-0000000000a2"'),
       '{assessment,errors,1,span}', '{"start":33,"end":37}')) $$,
  'PT422', 'VALIDATION_ERROR', 'trecho em code points (não UTF-16) é recusado'
);
select is((select count(*)::int from app.productions), 1, 'a chamada recusada não deixou produção pela metade');

select throws_ok(
  $$ select api.save_assessment(jsonb_set(jsonb_set((select payload from tpl where name = 'base'),
       '{request_id}', '"00000000-0000-4000-8000-0000000000a3"'), '{methodology_version}', '"9.9.9"')) $$,
  'PT422', 'METHOD_UNSUPPORTED', 'metodologia desconhecida'
);
select throws_ok(
  $$ select api.save_assessment(jsonb_set(jsonb_set((select payload from tpl where name = 'base'),
       '{request_id}', '"00000000-0000-4000-8000-0000000000a4"'), '{assessment,estimate}',
       '{"score":null,"range":null,"cefr":null,"nclc":null,"nclc_range":null,"nclc_kind":"conditional","limitations":[]}')) $$,
  'PT422', 'VALIDATION_ERROR', 'sem nota, sem faixa e sem limitação: recusado pela restrição do banco (nota inventada ou omissão)'
);

-- Revisão e reavaliação --------------------------------------------------------------------------------
select is(
  api.save_assessment(jsonb_set(jsonb_set(jsonb_set((select payload from tpl where name = 'base'),
    '{request_id}', '"00000000-0000-4000-8000-0000000000a5"'),
    '{link}', jsonb_build_object('kind', 'reevaluation', 'version_id', (select result ->> 'version_id' from app.operation_receipts where request_id = '00000000-0000-4000-8000-0000000000a1'))),
    '{assessment,errors}', '[]')) -> 'result' ->> 'version_no',
  '1', 'reavaliação do mesmo texto: nova avaliação na mesma versão'
);
select throws_ok(
  $$ select api.save_assessment(jsonb_set(jsonb_set(jsonb_set(jsonb_set((select payload from tpl where name = 'base'),
       '{request_id}', '"00000000-0000-4000-8000-0000000000a6"'),
       '{link}', jsonb_build_object('kind', 'reevaluation', 'version_id', (select result ->> 'version_id' from app.operation_receipts where request_id = '00000000-0000-4000-8000-0000000000a1'))),
       '{input,original_text}', '"Texte modifié."'), '{assessment,errors}', '[]')) $$,
  'PT422', 'VALIDATION_ERROR', 'reavaliação com texto mudado é recusada (texto mudado é revisão)'
);
select is(
  api.save_assessment(jsonb_set(jsonb_set(jsonb_set(jsonb_set((select payload from tpl where name = 'base'),
    '{request_id}', '"00000000-0000-4000-8000-0000000000a7"'),
    '{link}', (select jsonb_build_object('kind', 'revision', 'production_id', result ->> 'production_id',
                                         'parent_version_id', result ->> 'version_id')
               from app.operation_receipts where request_id = '00000000-0000-4000-8000-0000000000a1')),
    '{input,original_text}', '"Je suis allée au marché avec ma sœur."'), '{assessment,errors}', '[]')) -> 'result' ->> 'version_no',
  '2', 'revisão vira a versão 2 da mesma produção'
);

-- Token OAuth de A: origem mcp ------------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated","client_id":"cliente-sintetico"}', true);
select lives_ok(
  $$ select api.save_assessment(jsonb_set(jsonb_set((select payload from tpl where name = 'base'),
       '{request_id}', '"00000000-0000-4000-8000-0000000000a8"'), '{assessment,errors}', '[]')) $$,
  'cliente OAuth grava'
);
select is(
  (select a.source_kind from app.assessments a join app.operation_receipts r on r.result ->> 'assessment_id' = a.id::text
   where r.request_id = '00000000-0000-4000-8000-0000000000a8'),
  'mcp', 'gravação pelo cliente OAuth tem origem mcp (ADR-16)'
);

-- Resultado global com as avaliações de A -------------------------------------------------------------------
select is(
  api.save_exam_assessment(jsonb_build_object(
    'schema_version', '0.1.0', 'plugin_version', '0.1.0', 'methodology_version', '0.0.0-test',
    'request_id', '00000000-0000-4000-8000-0000000000e1', 'session_id', null,
    'items', jsonb_build_array(
      jsonb_build_object('task_type', 1, 'assessment_id', null, 'missing_reason', 'not_submitted'),
      jsonb_build_object('task_type', 2, 'assessment_id',
        (select result ->> 'assessment_id' from app.operation_receipts where request_id = '00000000-0000-4000-8000-0000000000a1'),
        'missing_reason', null),
      jsonb_build_object('task_type', 3, 'assessment_id', null, 'missing_reason', 'not_submitted')),
    'status', 'indeterminate',
    'global_estimate', jsonb_build_object('score', null, 'range', null, 'cefr', null, 'nclc', null, 'nclc_range', null,
      'nclc_kind', 'global_estimate', 'limitations', jsonb_build_array('Tâches 1 e 3 não enviadas.')),
    'compliance', jsonb_build_object('items', '[]'::jsonb, 'risk_a1_not_attained', 'not_verifiable'),
    'summary_md', 'Resumo sintético.', 'references', '[]'::jsonb, 'model_label', null)) ->> 'status',
  'saved', 'resultado global salvo com sessão não cronometrada criada pelo servidor'
);
select is((select count(*)::int from app.exam_assessment_items), 3, 'três linhas congeladas');

-- B não alcança nada de A -----------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
select lives_ok($$ select api.set_consent('storage', true, '0.1.0') $$, 'B concede armazenamento');
select throws_ok(
  $$ select api.save_assessment(jsonb_set(jsonb_set(jsonb_set((select payload from tpl where name = 'base'),
       '{request_id}', '"00000000-0000-4000-8000-0000000000b1"'),
       '{link}', jsonb_build_object('kind', 'reevaluation', 'version_id', '20000000-0000-4000-8000-00000000000a')),
       '{assessment,errors}', '[]')) $$,
  'PT404', 'NOT_FOUND', 'B não reavalia versão que não é dele'
);
select throws_ok(
  $$ select api.get_operation_receipt('save_assessment', '00000000-0000-4000-8000-0000000000a1') $$,
  'PT404', 'NOT_FOUND', 'B não lê o recibo de A, mesmo com o request_id'
);

-- Revogação vale na hora ------------------------------------------------------------------------------------
select lives_ok($$ select api.set_consent('storage', false, '0.1.0') $$, 'B revoga');
select throws_ok($$ select api.save_assessment((select payload from tpl where name = 'base')) $$,
  'PT403', 'CONSENT_REQUIRED', 'depois de revogar, nada é salvo');

select * from finish();
rollback;
