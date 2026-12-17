-- TRK-02 — séries de progresso (FR-08, FR-11; PRD §6.1–§6.2; ARCHITECTURE §7 `get_progress`).
--
-- api.get_progress: séries separadas por tarefa (Tâche 1, 2 e 3) e da EE global (prova completa), em
-- ordem cronológica, só do titular (RLS + filtro explícito). Nunca inventa nota: ponto sem nota nem
-- faixa sai como indeterminado (lacuna, não zero) e faixas saem como faixas.
--   versions: 'first' (padrão — primeira avaliação de cada produção, prática nova, PRD §6.2), 'latest'
--             (avaliação mais recente da última versão de cada produção) ou 'all' (todas);
--   filtros: task_type, mode, methodology_version, from, to (ISO 8601), versions. Chave desconhecida é
--   recusada. A política de versões é aplicada antes do período: "primeira" é a primeira de verdade.
--   Até 200 pontos por série (os mais recentes), com `truncated` quando houver mais.

create function app.progress_point(a app.assessments, v app.production_versions, p app.productions)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'assessment_id', a.id, 'production_id', p.id, 'version_no', v.version_no, 'created_at', a.created_at,
    'mode', a.mode, 'status', a.status, 'score', a.score,
    'score_range', case when a.score_min is null then null else jsonb_build_object('min', a.score_min, 'max', a.score_max) end,
    'cefr', a.cefr, 'nclc', a.nclc,
    'nclc_range', case when a.nclc_min is null then null else jsonb_build_object('min', a.nclc_min, 'max', a.nclc_max) end,
    'indeterminate', a.score is null and a.score_min is null,
    'methodology_version', a.methodology_version, 'source_kind', a.source_kind)
$$;

grant execute on function app.progress_point(app.assessments, app.production_versions, app.productions) to authenticated;

create function api.get_progress(p_filters jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := app.require_user();
  v_filters jsonb := coalesce(p_filters, '{}'::jsonb);
  v_key text;
  v_task smallint;
  v_from timestamptz;
  v_to timestamptz;
  v_policy text := coalesce(v_filters ->> 'versions', 'first');
  v_limit constant integer := 200;
  v_tasks jsonb := '[]'::jsonb;
  v_points jsonb;
  v_total integer;
  v_global jsonb;
  v_global_total integer;
  v_methods jsonb;
  t smallint;
begin
  if jsonb_typeof(v_filters) <> 'object' then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'filtros devem ser um objeto';
  end if;
  for v_key in select jsonb_object_keys(v_filters) loop
    if v_key not in ('task_type', 'mode', 'methodology_version', 'from', 'to', 'versions') then
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = format('filtro desconhecido: %s', v_key);
    end if;
  end loop;
  if v_policy not in ('first', 'latest', 'all') then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'versions deve ser first, latest ou all';
  end if;
  if v_filters ? 'task_type' then
    if (v_filters ->> 'task_type') !~ '^[123]$' then
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'task_type deve ser 1, 2 ou 3';
    end if;
    v_task := (v_filters ->> 'task_type')::smallint;
  end if;
  if v_filters ? 'mode' and v_filters ->> 'mode' not in ('individual', 'complete') then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'mode deve ser individual ou complete';
  end if;
  begin
    v_from := (v_filters ->> 'from')::timestamptz;
    v_to := (v_filters ->> 'to')::timestamptz;
  exception when others then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'from e to devem ser datas ISO 8601';
  end;

  for t in select g::smallint from generate_series(1, 3) g where v_task is null or g = v_task loop
    with ranked as (
      select a, v, p,
        row_number() over (partition by p.id order by a.created_at, a.id) as rn_first,
        row_number() over (partition by p.id order by v.version_no desc, a.created_at desc, a.id desc) as rn_latest
      from app.assessments a
      join app.production_versions v on v.id = a.version_id and v.user_id = a.user_id
      join app.productions p on p.id = v.production_id and p.user_id = v.user_id
      where a.user_id = v_uid and p.task_type = t
        and a.status in ('complete', 'partial')
        and (not v_filters ? 'mode' or a.mode = v_filters ->> 'mode')
        and (not v_filters ? 'methodology_version' or a.methodology_version = v_filters ->> 'methodology_version')
    ), chosen as (
      select * from ranked
      where (v_policy = 'all' or (v_policy = 'first' and rn_first = 1) or (v_policy = 'latest' and rn_latest = 1))
        and (v_from is null or (a).created_at >= v_from)
        and (v_to is null or (a).created_at < v_to)
    ), recent as (
      select * from chosen order by (a).created_at desc, (a).id desc limit v_limit
    )
    select coalesce(jsonb_agg(app.progress_point(r.a, r.v, r.p) order by (r.a).created_at, (r.a).id), '[]'::jsonb),
           (select count(*)::int from chosen)
      into v_points, v_total
    from recent r;
    v_tasks := v_tasks || jsonb_build_array(jsonb_build_object(
      'task_type', t, 'points', v_points, 'count', v_total,
      'scored_count', (select count(*)::int from jsonb_array_elements(v_points) x where not (x ->> 'indeterminate')::boolean),
      'truncated', v_total > jsonb_array_length(v_points)));
  end loop;

  -- EE global: série própria, nunca misturada às tarefas.
  with chosen as (
    select e from app.exam_assessments e
    where e.user_id = v_uid
      and (not v_filters ? 'methodology_version' or e.methodology_version = v_filters ->> 'methodology_version')
      and (v_from is null or e.created_at >= v_from)
      and (v_to is null or e.created_at < v_to)
  ), recent as (
    select * from chosen order by (e).created_at desc, (e).id desc limit v_limit
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'exam_assessment_id', (r.e).id, 'session_id', (r.e).session_id, 'created_at', (r.e).created_at,
      'status', (r.e).status, 'score', (r.e).global_score,
      'score_range', case when (r.e).global_score_min is null then null
                          else jsonb_build_object('min', (r.e).global_score_min, 'max', (r.e).global_score_max) end,
      'cefr', (r.e).global_cefr, 'nclc', (r.e).global_nclc,
      'nclc_range', case when (r.e).global_nclc_min is null then null
                         else jsonb_build_object('min', (r.e).global_nclc_min, 'max', (r.e).global_nclc_max) end,
      'indeterminate', (r.e).global_score is null and (r.e).global_score_min is null,
      'methodology_version', (r.e).methodology_version, 'source_kind', (r.e).source_kind)
      order by (r.e).created_at, (r.e).id), '[]'::jsonb),
    (select count(*)::int from chosen)
    into v_global, v_global_total
  from recent r;

  select coalesce(jsonb_agg(distinct m), '[]'::jsonb) into v_methods from (
    select x ->> 'methodology_version' as m from jsonb_array_elements(v_tasks) s, jsonb_array_elements(s -> 'points') x
    union select x ->> 'methodology_version' from jsonb_array_elements(v_global) x
  ) q where m is not null;

  return jsonb_build_object(
    'versions', v_policy,
    'task_series', v_tasks,
    'global_series', jsonb_build_object(
      'points', v_global, 'count', v_global_total,
      'scored_count', (select count(*)::int from jsonb_array_elements(v_global) x where not (x ->> 'indeterminate')::boolean),
      'truncated', v_global_total > jsonb_array_length(v_global)),
    'methodology_versions', v_methods
  );
end;
$$;

grant execute on function api.get_progress(jsonb) to authenticated;
