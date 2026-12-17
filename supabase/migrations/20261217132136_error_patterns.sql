-- TRK-04 — padrões de erro (FR-12; PRD §6.1 "Erros", §6.2; ARCHITECTURE §7 `get_error_patterns`).
--
-- api.get_error_patterns: contagens por categoria estável (as 10 do contrato, sempre na mesma ordem),
-- erros efetivos separados de sugestões de estilo (estilo nunca conta como erro), taxa descritiva
-- `100 × erros ÷ palavras do original` só com palavras > 0, denominador e tamanho da amostra sempre
-- informados, exemplos próprios recentes e tendência mensal. Categoria principal conta; etiquetas
-- secundárias aparecem à parte, sem dupla contagem. Mesma política de versões do get_progress
-- (padrão `first`: o mesmo texto reavaliado não duplica erros).
--   filtros: task_type, methodology_version, from, to, versions, category, examples (0–5, padrão 3).

create function api.get_error_patterns(p_filters jsonb default '{}'::jsonb)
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
  v_examples integer := 3;
  v_categories constant text[] := array['spelling', 'grammar_agreement', 'verb_tense_mood', 'preposition',
    'pronoun', 'syntax', 'lexicon', 'cohesion', 'register', 'other'];
  v_ids uuid[];
  v_words integer;
  v_result jsonb;
begin
  if jsonb_typeof(v_filters) <> 'object' then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'filtros devem ser um objeto';
  end if;
  for v_key in select jsonb_object_keys(v_filters) loop
    if v_key not in ('task_type', 'methodology_version', 'from', 'to', 'versions', 'category', 'examples') then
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
  if v_filters ? 'category' and not (v_filters ->> 'category' = any (v_categories)) then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'categoria de erro desconhecida';
  end if;
  if v_filters ? 'examples' then
    if (v_filters ->> 'examples') !~ '^[0-5]$' then
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'examples deve ser de 0 a 5';
    end if;
    v_examples := (v_filters ->> 'examples')::integer;
  end if;
  begin
    v_from := (v_filters ->> 'from')::timestamptz;
    v_to := (v_filters ->> 'to')::timestamptz;
  exception when others then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'from e to devem ser datas ISO 8601';
  end;

  -- Avaliações consideradas (mesma política de versões do get_progress, aplicada antes do período).
  with ranked as (
    select a.id, a.created_at,
      row_number() over (partition by p.id order by a.created_at, a.id) as rn_first,
      row_number() over (partition by p.id order by v.version_no desc, a.created_at desc, a.id desc) as rn_latest
    from app.assessments a
    join app.production_versions v on v.id = a.version_id and v.user_id = a.user_id
    join app.productions p on p.id = v.production_id and p.user_id = v.user_id
    where a.user_id = v_uid and a.status in ('complete', 'partial')
      and (v_task is null or p.task_type = v_task)
      and (not v_filters ? 'methodology_version' or a.methodology_version = v_filters ->> 'methodology_version')
  )
  select coalesce(array_agg(id), '{}') into v_ids from ranked
  where (v_policy = 'all' or (v_policy = 'first' and rn_first = 1) or (v_policy = 'latest' and rn_latest = 1))
    and (v_from is null or created_at >= v_from) and (v_to is null or created_at < v_to);

  select coalesce(sum(nullif(a.word_counts ->> 'original', '')::integer), 0) into v_words
  from app.assessments a where a.id = any (v_ids) and a.user_id = v_uid and jsonb_typeof(a.word_counts -> 'original') = 'number';

  with errs as (
    select e.*, a.created_at as assessed_at from app.identified_errors e
    join app.assessments a on a.id = e.assessment_id and a.user_id = e.user_id
    where e.user_id = v_uid and e.assessment_id = any (v_ids)
  ), cats as (
    select c, ord from unnest(v_categories) with ordinality as u(c, ord)
    where not v_filters ? 'category' or c = v_filters ->> 'category'
  )
  select jsonb_build_object(
    'versions', v_policy,
    'assessments', cardinality(v_ids),
    'words', v_words,
    'totals', jsonb_build_object(
      'errors', (select count(*)::int from errs where kind = 'error' and (not v_filters ? 'category' or category_code = v_filters ->> 'category')),
      'style', (select count(*)::int from errs where kind = 'style' and (not v_filters ? 'category' or category_code = v_filters ->> 'category')),
      'per_100_words', case when v_words > 0 then round(100.0 * (select count(*) from errs where kind = 'error'
        and (not v_filters ? 'category' or category_code = v_filters ->> 'category')) / v_words, 2) end),
    'categories', coalesce((select jsonb_agg(jsonb_build_object(
        'category_code', cats.c,
        'errors', (select count(*)::int from errs where kind = 'error' and category_code = cats.c),
        'style', (select count(*)::int from errs where kind = 'style' and category_code = cats.c),
        'as_secondary', (select count(*)::int from errs where kind = 'error' and cats.c = any (secondary_tags)),
        'per_100_words', case when v_words > 0 then
          round(100.0 * (select count(*) from errs where kind = 'error' and category_code = cats.c) / v_words, 2) end,
        'examples', coalesce((select jsonb_agg(x order by x ->> 'assessed_at' desc) from (
            select jsonb_build_object('assessment_id', assessment_id, 'original', original, 'correction', correction,
                     'explanation', explanation, 'assessed_at', assessed_at) as x
            from errs where kind = 'error' and category_code = cats.c
            order by assessed_at desc, ordinal limit v_examples) ex), '[]'::jsonb))
      order by cats.ord) from cats), '[]'::jsonb),
    'by_month', coalesce((select jsonb_agg(m order by m ->> 'month') from (
        select jsonb_build_object(
          'month', to_char(date_trunc('month', a.created_at at time zone 'UTC'), 'YYYY-MM'),
          'assessments', count(*)::int,
          'words', coalesce(sum(case when jsonb_typeof(a.word_counts -> 'original') = 'number' then (a.word_counts ->> 'original')::int end), 0),
          'errors', coalesce(sum((select count(*) from errs where errs.assessment_id = a.id and kind = 'error'
                                  and (not v_filters ? 'category' or category_code = v_filters ->> 'category'))), 0)::int) as m
        from app.assessments a where a.id = any (v_ids) and a.user_id = v_uid
        group by date_trunc('month', a.created_at at time zone 'UTC')) months), '[]'::jsonb)
  ) into v_result;

  -- Taxa mensal descritiva (só com palavras > 0).
  return jsonb_set(v_result, '{by_month}', coalesce((
    select jsonb_agg(m || jsonb_build_object('per_100_words',
      case when (m ->> 'words')::int > 0 then round(100.0 * (m ->> 'errors')::int / (m ->> 'words')::int, 2) end)
      order by m ->> 'month')
    from jsonb_array_elements(v_result -> 'by_month') m), '[]'::jsonb));
end;
$$;

grant execute on function api.get_error_patterns(jsonb) to authenticated;
