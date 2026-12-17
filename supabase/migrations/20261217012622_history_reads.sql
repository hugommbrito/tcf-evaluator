-- BE-07 — leitura do histórico (FR-08; ARCHITECTURE §5.1, §7): listagem paginada por cursor estável
-- (created_at, id), sem textos, e detalhe de uma avaliação. Só do titular (RLS + filtro explícito);
-- página de até 50; filtros validados; cursor opaco e conferido. Perfil e metas: BE-05.

-- Cursor opaco: base64url de "created_at|id" (UTC, microssegundos).
create function app.encode_cursor(p_created timestamptz, p_id uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select rtrim(translate(encode(convert_to(
    to_char(p_created at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') || '|' || p_id::text, 'UTF8'),
    'base64'), E'+/\n', '-_'), '=')
$$;

create function app.decode_cursor(p_cursor text, out created_at timestamptz, out id uuid)
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_b64 text;
  v_raw text;
begin
  if p_cursor !~ '^[A-Za-z0-9_-]{1,200}$' then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'cursor inválido';
  end if;
  v_b64 := translate(p_cursor, '-_', '+/');
  v_b64 := v_b64 || repeat('=', (4 - length(v_b64) % 4) % 4);
  begin
    v_raw := convert_from(decode(v_b64, 'base64'), 'UTF8');
    created_at := (split_part(v_raw, '|', 1) || '+00')::timestamptz;
    id := split_part(v_raw, '|', 2)::uuid;
  exception when others then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'cursor inválido';
  end;
end;
$$;

-- Resumo de uma avaliação (packages/schemas AssessmentSummary).
create function app.assessment_summary(a app.assessments, v app.production_versions, p app.productions)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'assessment_id', a.id, 'production_id', p.id, 'version_id', v.id, 'version_no', v.version_no,
    'task_type', p.task_type, 'mode', a.mode, 'status', a.status, 'score', a.score,
    'score_range', case when a.score_min is null then null
                        else jsonb_build_object('min', a.score_min, 'max', a.score_max) end,
    'cefr', a.cefr, 'nclc', a.nclc,
    'nclc_range', case when a.nclc_min is null then null
                       else jsonb_build_object('min', a.nclc_min, 'max', a.nclc_max) end,
    'methodology_version', a.methodology_version, 'source_kind', a.source_kind, 'created_at', a.created_at)
$$;

grant execute on function app.encode_cursor(timestamptz, uuid), app.decode_cursor(text),
  app.assessment_summary(app.assessments, app.production_versions, app.productions) to authenticated;

/**
 * Lista as avaliações do titular, das mais recentes para as mais antigas, sem textos.
 * Filtros (todos opcionais): task_type 1–3, mode, methodology_version, from, to (ISO 8601), cursor,
 * limit 1–50 (padrão 20). Chave desconhecida é recusada.
 */
create function api.list_assessments(p_filters jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := app.require_user();
  v_filters jsonb := coalesce(p_filters, '{}'::jsonb);
  v_key text;
  v_limit integer := 20;
  v_task smallint;
  v_from timestamptz;
  v_to timestamptz;
  v_cur_created timestamptz;
  v_cur_id uuid;
  v_items jsonb := '[]'::jsonb;
  v_count integer := 0;
  v_last_created timestamptz;
  v_last_id uuid;
  v_more boolean := false;
  r record;
begin
  if jsonb_typeof(v_filters) <> 'object' then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'filtros devem ser um objeto';
  end if;
  for v_key in select jsonb_object_keys(v_filters) loop
    if v_key not in ('task_type', 'mode', 'methodology_version', 'from', 'to', 'cursor', 'limit') then
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = format('filtro desconhecido: %s', v_key);
    end if;
  end loop;
  if v_filters ? 'limit' then
    if (v_filters ->> 'limit') !~ '^[0-9]{1,3}$' or (v_filters ->> 'limit')::int not between 1 and 50 then
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'limit deve ser de 1 a 50';
    end if;
    v_limit := (v_filters ->> 'limit')::int;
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
  if v_filters ? 'cursor' then
    select c.created_at, c.id into v_cur_created, v_cur_id from app.decode_cursor(v_filters ->> 'cursor') c;
  end if;

  for r in
    select a, v, p
    from app.assessments a
    join app.production_versions v on v.id = a.version_id and v.user_id = a.user_id
    join app.productions p on p.id = v.production_id and p.user_id = v.user_id
    where a.user_id = v_uid
      and a.status in ('complete', 'partial')
      and (v_task is null or p.task_type = v_task)
      and (not v_filters ? 'mode' or a.mode = v_filters ->> 'mode')
      and (not v_filters ? 'methodology_version' or a.methodology_version = v_filters ->> 'methodology_version')
      and (v_from is null or a.created_at >= v_from)
      and (v_to is null or a.created_at < v_to)
      and (v_cur_id is null or (a.created_at, a.id) < (v_cur_created, v_cur_id))
    order by a.created_at desc, a.id desc
    limit v_limit + 1
  loop
    if v_count = v_limit then
      v_more := true;
      exit;
    end if;
    v_items := v_items || jsonb_build_array(app.assessment_summary(r.a, r.v, r.p));
    v_last_created := (r.a).created_at;
    v_last_id := (r.a).id;
    v_count := v_count + 1;
  end loop;

  return jsonb_build_object(
    'items', v_items,
    'next_cursor', case when v_more then app.encode_cursor(v_last_created, v_last_id) end
  );
end;
$$;

/** Detalhe de uma avaliação do titular: entrada, avaliação e erros como foram salvos. */
create function api.get_assessment(p_assessment_id uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := app.require_user();
  a app.assessments;
  v app.production_versions;
  p app.productions;
begin
  select * into a from app.assessments where id = p_assessment_id and user_id = v_uid;
  if not found then
    raise exception using errcode = 'PT404', message = 'NOT_FOUND', detail = 'avaliação não encontrada nesta conta';
  end if;
  select * into v from app.production_versions where id = a.version_id;
  select * into p from app.productions where id = v.production_id;

  return jsonb_build_object(
    'summary', app.assessment_summary(a, v, p),
    'parent_version_id', v.parent_version_id,
    'input', jsonb_build_object(
      'prompt_text', p.prompt_text, 'prompt_origin', p.prompt_origin,
      'source_documents', p.source_documents, 'original_text', v.original_text,
      'part_boundaries', v.part_boundaries),
    'assessment', jsonb_build_object(
      'status', a.status,
      'estimate', jsonb_build_object(
        'score', a.score,
        'range', case when a.score_min is null then null else jsonb_build_object('min', a.score_min, 'max', a.score_max) end,
        'cefr', a.cefr, 'nclc', a.nclc,
        'nclc_range', case when a.nclc_min is null then null else jsonb_build_object('min', a.nclc_min, 'max', a.nclc_max) end,
        'nclc_kind', 'conditional', 'limitations', a.limitations),
      'compliance', a.compliance, 'word_counts', a.word_counts, 'criteria', a.criteria,
      'sections', a.sections, 'corrected', a.corrected, 'improved', a.improved,
      'errors', coalesce((
        select jsonb_agg(jsonb_build_object(
          'category_code', e.category_code, 'kind', e.kind,
          'span', jsonb_build_object('start', e.span_start, 'end', e.span_end),
          'original', e.original, 'correction', e.correction, 'explanation', e.explanation,
          'rule_reference', e.rule_reference, 'secondary_tags', to_jsonb(e.secondary_tags))
          order by e.ordinal)
        from app.identified_errors e where e.assessment_id = a.id and e.user_id = v_uid), '[]'::jsonb),
      'references', a."references", 'model_label', a.model_label)
  );
end;
$$;

grant execute on function api.list_assessments(jsonb), api.get_assessment(uuid) to authenticated;
