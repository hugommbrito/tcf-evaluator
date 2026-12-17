-- BE-03 — tabelas do domínio no schema app (ARCHITECTURE §5; ADR-07, ADR-19).
--
-- Regras:
--   * Toda tabela de usuário tem user_id. Tabelas filhas ligam-se ao pai por FK composta
--     (pai_id, user_id) → (id, user_id): um registro nunca aponta para dado de outro titular, nem por
--     engano do código (integridade entre tenants, §5.1).
--   * Texto submetido, avaliações, erros, resultados globais, consentimentos e recibos são imutáveis
--     (gatilho recusa UPDATE). Exclusão só pelos caminhos do BE-08.
--   * content_hash da versão é calculado pelo banco (sha256 do texto em UTF-8), nunca informado.
--   * RLS habilitada e nenhuma política nem privilégio aqui: tudo negado para anon e authenticated
--     até o BE-04, que concede o mínimo para as funções do schema api.
--   * Nada de dados: a metodologia real entra no COR-01 (E2); testes usam versões sintéticas.

-- Funções auxiliares ------------------------------------------------------------------------------

create function app.forbid_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'PT409', message = 'IMMUTABLE',
    detail = format('%s não pode ser alterado depois de gravado', tg_table_name);
end;
$$;

create function app.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Metodologia (§5.1): só migrations de release gravam; imutável ------------------------------------

create table app.assessment_methodologies (
  version text primary key
    check (version ~ '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$'),
  reference_set_id text not null check (length(reference_set_id) between 1 and 100),
  digest text not null check (digest ~ '^[0-9a-f]{64}$'),
  changelog text not null default '' check (length(changelog) <= 20000),
  released_at timestamptz not null default now()
);
comment on table app.assessment_methodologies is
  'Versões da metodologia de avaliação (baseline, tabelas, vigência). Imutável; gravada só por migration de release.';

create trigger assessment_methodologies_immutable
  before update on app.assessment_methodologies
  for each row execute function app.forbid_update();

-- Perfil e consentimentos (FR-06, FR-10) -----------------------------------------------------------

create table app.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  locale text not null default 'pt-BR' check (locale in ('pt-BR', 'fr', 'en')),
  target_nclc smallint check (target_nclc between 4 and 10),
  exam_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at
  before update on app.profiles
  for each row execute function app.set_updated_at();

create table app.user_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  purpose text not null check (purpose in ('storage', 'analytics')),
  granted boolean not null,
  policy_version text not null
    check (policy_version ~ '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$'),
  -- Canal derivado do token: first_party (portal ou tela de consentimento) ou oauth_client (MCP).
  via text not null check (via in ('first_party', 'oauth_client')),
  recorded_at timestamptz not null default clock_timestamp()
);
comment on table app.user_consents is
  'Histórico append-only de decisões de consentimento; vale a mais recente por finalidade.';

create index user_consents_current_idx on app.user_consents (user_id, purpose, recorded_at desc);

create trigger user_consents_immutable
  before update on app.user_consents
  for each row execute function app.forbid_update();

-- Sessões de prova (§5.1–§5.2). No E1 só a não cronometrada, criada pelo resultado global ---------

create table app.exam_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  mode text not null check (mode in ('timed', 'untimed')),
  status text not null check (status in ('draft', 'active', 'submitted', 'expired', 'abandoned')),
  started_at timestamptz,
  deadline_at timestamptz,
  submitted_at timestamptz,
  time_allocation jsonb check (time_allocation is null or jsonb_typeof(time_allocation) = 'object'),
  timing_source text check (timing_source in ('server')),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check (status = 'draft' or started_at is not null),
  check (status <> 'submitted' or submitted_at is not null),
  check (mode = 'untimed' or status = 'draft' or (deadline_at is not null and timing_source = 'server')),
  check (deadline_at is null or started_at is null or deadline_at > started_at)
);

create index exam_sessions_user_idx on app.exam_sessions (user_id, created_at desc);

-- Transições válidas: draft → active | abandoned; active → submitted | expired | abandoned.
-- Estados finais não mudam. O prazo é do servidor (E4).
create function app.guard_session_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id <> old.id or new.user_id <> old.user_id or new.mode <> old.mode then
    raise exception using errcode = 'PT409', message = 'IMMUTABLE', detail = 'identidade e modo da sessão não mudam';
  end if;
  if new.status <> old.status and not (
    (old.status = 'draft' and new.status in ('active', 'abandoned'))
    or (old.status = 'active' and new.status in ('submitted', 'expired', 'abandoned'))
  ) then
    raise exception using errcode = 'PT409', message = 'VERSION_CONFLICT',
      detail = format('transição de sessão inválida: %s → %s', old.status, new.status);
  end if;
  if old.status <> 'draft' and (new.deadline_at is distinct from old.deadline_at
      or new.started_at is distinct from old.started_at
      or new.time_allocation is distinct from old.time_allocation) then
    raise exception using errcode = 'PT409', message = 'IMMUTABLE', detail = 'prazo e alocação fixos depois do início';
  end if;
  return new;
end;
$$;

create trigger exam_sessions_transition
  before update on app.exam_sessions
  for each row execute function app.guard_session_transition();

-- Produções e versões (ADR-07) ---------------------------------------------------------------------

create table app.productions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid,
  task_type smallint not null check (task_type between 1 and 3),
  prompt_text text check (prompt_text is null or length(prompt_text) between 1 and 10000),
  prompt_origin text not null check (prompt_origin in ('user_provided', 'original_training')),
  source_documents jsonb not null default '[]'
    check (jsonb_typeof(source_documents) = 'array' and jsonb_array_length(source_documents) <= 2),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check (task_type = 3 or source_documents = '[]'::jsonb),
  foreign key (session_id, user_id) references app.exam_sessions (id, user_id)
    on delete set null (session_id)
);

create index productions_user_idx on app.productions (user_id, created_at desc, id);
create index productions_session_idx on app.productions (session_id, user_id);
-- No simulado, uma produção por tarefa.
create unique index productions_session_task_key on app.productions (session_id, task_type)
  where session_id is not null;

create table app.production_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  production_id uuid not null,
  parent_version_id uuid,
  version_no integer not null check (version_no >= 1),
  original_text text not null check (length(original_text) between 1 and 20000),
  part_boundaries jsonb check (part_boundaries is null or jsonb_typeof(part_boundaries) = 'array'),
  status text not null default 'submitted' check (status in ('draft', 'submitted')),
  submitted_at timestamptz,
  content_hash text not null,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (id, production_id, user_id),
  unique (production_id, version_no),
  check ((status = 'submitted') = (submitted_at is not null)),
  check (parent_version_id is null or parent_version_id <> id),
  check (version_no > 1 or parent_version_id is null),
  foreign key (production_id, user_id) references app.productions (id, user_id) on delete cascade,
  -- A versão de origem pertence à mesma produção e ao mesmo titular.
  foreign key (parent_version_id, production_id, user_id)
    references app.production_versions (id, production_id, user_id)
);

create index production_versions_production_idx on app.production_versions (production_id, user_id);
create index production_versions_parent_idx on app.production_versions (parent_version_id);

-- Hash do texto calculado aqui; versão submetida é imutável; rascunho (E4) só muda texto e status.
create function app.guard_production_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.status = 'submitted' then
      raise exception using errcode = 'PT409', message = 'IMMUTABLE', detail = 'versão submetida não muda';
    end if;
    if new.id <> old.id or new.user_id <> old.user_id or new.production_id <> old.production_id
        or new.version_no <> old.version_no
        or new.parent_version_id is distinct from old.parent_version_id then
      raise exception using errcode = 'PT409', message = 'IMMUTABLE', detail = 'vínculos da versão não mudam';
    end if;
  end if;
  new.content_hash := encode(sha256(convert_to(new.original_text, 'UTF8')), 'hex');
  return new;
end;
$$;

create trigger production_versions_guard
  before insert or update on app.production_versions
  for each row execute function app.guard_production_version();

-- Avaliações de tarefa (§5.1, §6) ------------------------------------------------------------------

create table app.assessments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  version_id uuid not null,
  methodology_version text not null references app.assessment_methodologies (version),
  schema_version text not null check (length(schema_version) <= 32),
  plugin_version text not null check (length(plugin_version) <= 32),
  -- ADR-16: derivado do token pela função de gravação; nunca vem do payload.
  source_kind text not null check (source_kind in ('mcp', 'manual_import')),
  model_label text check (length(model_label) <= 100),
  mode text not null check (mode in ('individual', 'complete')),
  status text not null check (status in ('pending', 'complete', 'partial', 'failed')),
  -- Estimativa em colunas (filtros e gráficos) + limitações; nada de nota inventada (§6.2).
  score smallint check (score between 0 and 20),
  score_min smallint check (score_min between 0 and 20),
  score_max smallint check (score_max between 0 and 20),
  cefr text check (cefr in ('A1_non_atteint', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'unknown')),
  nclc smallint check (nclc between 4 and 10),
  nclc_min smallint check (nclc_min between 4 and 10),
  nclc_max smallint check (nclc_max between 4 and 10),
  limitations jsonb not null default '[]' check (jsonb_typeof(limitations) = 'array'),
  compliance jsonb not null check (jsonb_typeof(compliance) = 'object'),
  word_counts jsonb not null check (jsonb_typeof(word_counts) = 'object'),
  criteria jsonb not null default '[]' check (jsonb_typeof(criteria) = 'array'),
  sections jsonb not null default '[]' check (jsonb_typeof(sections) = 'array'),
  corrected jsonb check (corrected is null or jsonb_typeof(corrected) = 'object'),
  improved jsonb check (improved is null or jsonb_typeof(improved) = 'object'),
  "references" jsonb not null default '[]' check (jsonb_typeof("references") = 'array'),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check ((score_min is null) = (score_max is null) and (score_min is null or score_min < score_max)),
  check (score is null or score_min is null or score between score_min and score_max),
  check ((nclc_min is null) = (nclc_max is null) and (nclc_min is null or nclc_min < nclc_max)),
  check (nclc is null or nclc_min is null),
  check (score is not null or score_min is not null or jsonb_array_length(limitations) > 0),
  foreign key (version_id, user_id) references app.production_versions (id, user_id) on delete cascade
);

create index assessments_user_created_idx on app.assessments (user_id, created_at desc, id desc);
create index assessments_version_idx on app.assessments (version_id, user_id);
create index assessments_methodology_idx on app.assessments (methodology_version);

create trigger assessments_immutable
  before update on app.assessments
  for each row execute function app.forbid_update();

create table app.identified_errors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  assessment_id uuid not null,
  ordinal smallint not null check (ordinal >= 0),
  category_code text not null check (category_code in (
    'spelling', 'grammar_agreement', 'verb_tense_mood', 'preposition', 'pronoun', 'syntax',
    'lexicon', 'cohesion', 'register', 'other')),
  kind text not null check (kind in ('error', 'style')),
  -- Índices UTF-16 do texto original, fim exclusivo (§6.2).
  span_start integer not null check (span_start >= 0),
  span_end integer not null,
  original text not null check (length(original) between 1 and 2000),
  correction text check (length(correction) <= 2000),
  explanation text not null check (length(explanation) between 1 and 2000),
  rule_reference text check (length(rule_reference) <= 200),
  secondary_tags text[] not null default '{}' check (secondary_tags <@ array[
    'spelling', 'grammar_agreement', 'verb_tense_mood', 'preposition', 'pronoun', 'syntax',
    'lexicon', 'cohesion', 'register', 'other']::text[] and cardinality(secondary_tags) <= 5),
  check (span_end > span_start),
  unique (assessment_id, ordinal),
  foreign key (assessment_id, user_id) references app.assessments (id, user_id) on delete cascade
);

create index identified_errors_assessment_idx on app.identified_errors (assessment_id, user_id);
create index identified_errors_user_category_idx on app.identified_errors (user_id, category_code);

create trigger identified_errors_immutable
  before update on app.identified_errors
  for each row execute function app.forbid_update();

-- Resultado global da prova (§5.1): congela as três tarefas consideradas -----------------------------

create table app.exam_assessments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  session_id uuid not null,
  methodology_version text not null references app.assessment_methodologies (version),
  schema_version text not null check (length(schema_version) <= 32),
  plugin_version text not null check (length(plugin_version) <= 32),
  source_kind text not null check (source_kind in ('mcp', 'manual_import')),
  model_label text check (length(model_label) <= 100),
  status text not null check (status in ('complete', 'partial', 'indeterminate')),
  global_score smallint check (global_score between 0 and 20),
  global_score_min smallint check (global_score_min between 0 and 20),
  global_score_max smallint check (global_score_max between 0 and 20),
  global_cefr text check (global_cefr in ('A1_non_atteint', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'unknown')),
  global_nclc smallint check (global_nclc between 4 and 10),
  global_nclc_min smallint check (global_nclc_min between 4 and 10),
  global_nclc_max smallint check (global_nclc_max between 4 and 10),
  limitations jsonb not null default '[]' check (jsonb_typeof(limitations) = 'array'),
  compliance jsonb not null check (jsonb_typeof(compliance) = 'object'),
  summary_md text not null check (length(summary_md) between 1 and 30000),
  "references" jsonb not null default '[]' check (jsonb_typeof("references") = 'array'),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check ((global_score_min is null) = (global_score_max is null)
    and (global_score_min is null or global_score_min < global_score_max)),
  check (global_score is null or global_score_min is null
    or global_score between global_score_min and global_score_max),
  check ((global_nclc_min is null) = (global_nclc_max is null)
    and (global_nclc_min is null or global_nclc_min < global_nclc_max)),
  check (global_nclc is null or global_nclc_min is null),
  check (status <> 'indeterminate' or (global_score is null and global_score_min is null)),
  check (status = 'complete' or jsonb_array_length(limitations) > 0),
  foreign key (session_id, user_id) references app.exam_sessions (id, user_id) on delete cascade
);

create index exam_assessments_user_idx on app.exam_assessments (user_id, created_at desc, id desc);
create index exam_assessments_session_idx on app.exam_assessments (session_id, user_id);

create trigger exam_assessments_immutable
  before update on app.exam_assessments
  for each row execute function app.forbid_update();

create table app.exam_assessment_items (
  exam_assessment_id uuid not null,
  user_id uuid not null,
  task_type smallint not null check (task_type between 1 and 3),
  assessment_id uuid,
  missing_reason text check (missing_reason in ('not_submitted', 'omitted')),
  primary key (exam_assessment_id, task_type),
  check ((assessment_id is null) <> (missing_reason is null)),
  foreign key (exam_assessment_id, user_id) references app.exam_assessments (id, user_id) on delete cascade,
  -- NO ACTION (checada no fim da instrução): excluir uma avaliação usada num resultado global exige
  -- excluir antes o resultado (BE-08); a exclusão da conta apaga os dois na mesma cascata.
  foreign key (assessment_id, user_id) references app.assessments (id, user_id)
);

create index exam_assessment_items_assessment_idx on app.exam_assessment_items (assessment_id, user_id);
create unique index exam_assessment_items_assessment_key on app.exam_assessment_items (exam_assessment_id, assessment_id)
  where assessment_id is not null;

-- A avaliação citada precisa ser da mesma tarefa da linha.
create function app.guard_exam_item()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_task smallint;
begin
  if new.assessment_id is not null then
    select p.task_type into v_task
    from app.assessments a
    join app.production_versions v on v.id = a.version_id and v.user_id = a.user_id
    join app.productions p on p.id = v.production_id and p.user_id = v.user_id
    where a.id = new.assessment_id and a.user_id = new.user_id;
    -- Avaliação inexistente para o titular: a FK composta responde (23503).
    if found and v_task <> new.task_type then
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR',
        detail = format('a avaliação citada na Tâche %s é de outra tarefa', new.task_type);
    end if;
  end if;
  return new;
end;
$$;

create trigger exam_assessment_items_guard
  before insert on app.exam_assessment_items
  for each row execute function app.guard_exam_item();

create trigger exam_assessment_items_immutable
  before update on app.exam_assessment_items
  for each row execute function app.forbid_update();

-- Recibos de operação (§7.1): chave idempotente por titular e operação --------------------------------

create table app.operation_receipts (
  user_id uuid not null references auth.users (id) on delete cascade,
  operation text not null check (operation in ('save_assessment', 'save_exam_assessment')),
  request_id uuid not null,
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  created_at timestamptz not null default now(),
  primary key (user_id, operation, request_id)
);

create trigger operation_receipts_immutable
  before update on app.operation_receipts
  for each row execute function app.forbid_update();

-- RLS ligada em tudo, sem políticas: negado para anon e authenticated até o BE-04 ------------------

alter table app.assessment_methodologies enable row level security;
alter table app.profiles enable row level security;
alter table app.user_consents enable row level security;
alter table app.exam_sessions enable row level security;
alter table app.productions enable row level security;
alter table app.production_versions enable row level security;
alter table app.assessments enable row level security;
alter table app.identified_errors enable row level security;
alter table app.exam_assessments enable row level security;
alter table app.exam_assessment_items enable row level security;
alter table app.operation_receipts enable row level security;
