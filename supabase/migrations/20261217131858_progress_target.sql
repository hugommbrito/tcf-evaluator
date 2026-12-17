-- TRK-05 — meta NCLC e distância (FR-10/FR-11; PRD §6.1 "Visão geral", §6.2 "Meta NCLC").
--
-- api.get_progress passa a trazer o bloco `target`:
--   * meta NCLC 4–10 opcional e data da prova opcional do perfil (nunca presumidas);
--   * limiar = menor nota /20 com aquele NCLC na tabela do IRCC da metodologia (app.nclc_threshold);
--   * distância em pontos SÓ a partir da EE global mais recente com status `complete` e nota ou faixa
--     (estimativa defensável). Resultado parcial ou indeterminado não projeta distância (`not_defensible`);
--     sem prova completa avaliada, `no_global`; faixa que contém o limiar, `uncertain` (sem ponto médio);
--   * metodologia da EE global usada fica visível; dias até a prova (UTC) quando houver data.
-- Notas de tarefas isoladas nunca entram na distância.

/** Menor nota /20 que corresponde ao NCLC na tabela do IRCC (4 → 4, 7 → 10, 10 → 16). */
create function app.nclc_threshold(p_nclc integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select min(s) from generate_series(0, 20) as s where app.ircc_nclc(s) = p_nclc
$$;

create function app.progress_target()
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := app.require_user();
  v_profile app.profiles;
  v_exam app.exam_assessments;
  v_threshold integer;
  v_status text;
  v_dmin integer;
  v_dmax integer;
  v_low integer;
  v_high integer;
  v_latest jsonb;
begin
  select * into v_profile from app.profiles where user_id = v_uid;
  select * into v_exam from app.exam_assessments where user_id = v_uid order by created_at desc, id desc limit 1;
  v_threshold := case when v_profile.target_nclc is null then null else app.nclc_threshold(v_profile.target_nclc) end;

  if v_exam.id is not null then
    v_latest := jsonb_build_object(
      'exam_assessment_id', v_exam.id, 'created_at', v_exam.created_at, 'status', v_exam.status,
      'score', v_exam.global_score,
      'score_range', case when v_exam.global_score_min is null then null
                          else jsonb_build_object('min', v_exam.global_score_min, 'max', v_exam.global_score_max) end,
      'nclc', v_exam.global_nclc,
      'nclc_range', case when v_exam.global_nclc_min is null then null
                         else jsonb_build_object('min', v_exam.global_nclc_min, 'max', v_exam.global_nclc_max) end,
      'methodology_version', v_exam.methodology_version);
    v_low := coalesce(v_exam.global_score, v_exam.global_score_min);
    v_high := coalesce(v_exam.global_score, v_exam.global_score_max);
  end if;

  if v_profile.target_nclc is null then
    v_status := 'no_target';
  elsif v_exam.id is null then
    v_status := 'no_global';
  elsif v_exam.status <> 'complete' or v_low is null then
    v_status := 'not_defensible';
  elsif v_low >= v_threshold then
    v_status := 'reached';
  elsif v_high < v_threshold then
    v_status := 'below';
    v_dmin := v_threshold - v_high;
    v_dmax := v_threshold - v_low;
  else
    v_status := 'uncertain';
  end if;

  return jsonb_build_object(
    'target_nclc', v_profile.target_nclc,
    'threshold_score', v_threshold,
    'exam_date', v_profile.exam_date,
    'days_until_exam', case when v_profile.exam_date is null then null
                            else v_profile.exam_date - (now() at time zone 'UTC')::date end,
    'status', v_status,
    'distance', case when v_status = 'below' then jsonb_build_object('min', v_dmin, 'max', v_dmax) end,
    'latest_global', v_latest
  );
end;
$$;

grant execute on function app.nclc_threshold(integer), app.progress_target() to authenticated;

create or replace function api.get_progress(p_filters jsonb default '{}'::jsonb)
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
    'methodology_versions', v_methods,
    'target', app.progress_target()
  );
end;
$$;
