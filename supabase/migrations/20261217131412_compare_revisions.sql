-- TRK-03 — revisões e comparação (FR-09; PRD §6.1 "Revisões"; ARCHITECTURE §5.2, §7 `compare_revisions`).
--
-- Revisões já são gravadas pelo api.save_assessment (BE-06): versão nova, imutável, filha de uma versão da
-- mesma produção e do mesmo titular (FK composta), numerada em sequência sob lock. Aqui, a leitura:
-- api.compare_revisions(produção, versão_a, versão_b) devolve a cadeia de versões da produção e, para as
-- duas versões escolhidas (padrão: a primeira e a última), o texto, a avaliação mais recente de cada uma,
-- os erros por categoria (efetivos × estilo) e se as metodologias diferem (alerta de comparabilidade).
-- O diff de palavras é calculado pelo servidor MCP e pelo portal (packages/assessment), não aqui.

create function app.version_snapshot(p_version_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with v as (
    select * from app.production_versions where id = p_version_id and user_id = (select auth.uid())
  ), a as (
    select x.* from app.assessments x join v on x.version_id = v.id and x.user_id = v.user_id
    where x.status in ('complete', 'partial')
    order by x.created_at desc, x.id desc
    limit 1
  )
  select jsonb_build_object(
    'version_id', v.id, 'version_no', v.version_no, 'parent_version_id', v.parent_version_id,
    'created_at', v.created_at, 'original_text', v.original_text,
    'assessment', (select jsonb_build_object(
        'assessment_id', a.id, 'created_at', a.created_at, 'status', a.status, 'score', a.score,
        'score_range', case when a.score_min is null then null else jsonb_build_object('min', a.score_min, 'max', a.score_max) end,
        'cefr', a.cefr, 'nclc', a.nclc,
        'nclc_range', case when a.nclc_min is null then null else jsonb_build_object('min', a.nclc_min, 'max', a.nclc_max) end,
        'methodology_version', a.methodology_version,
        'word_count', (a.word_counts ->> 'original')::integer,
        'errors_by_category', coalesce((
          select jsonb_object_agg(category_code, n) from (
            select e.category_code, count(*)::int as n from app.identified_errors e
            where e.assessment_id = a.id and e.user_id = a.user_id and e.kind = 'error'
            group by e.category_code) c), '{}'::jsonb),
        'error_count', (select count(*)::int from app.identified_errors e
                        where e.assessment_id = a.id and e.user_id = a.user_id and e.kind = 'error'),
        'style_count', (select count(*)::int from app.identified_errors e
                        where e.assessment_id = a.id and e.user_id = a.user_id and e.kind = 'style'))
      from a)
  )
  from v
$$;

grant execute on function app.version_snapshot(uuid) to authenticated;

create function api.compare_revisions(p_production_id uuid, p_version_a uuid default null, p_version_b uuid default null)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := app.require_user();
  v_prod app.productions;
  v_a uuid := p_version_a;
  v_b uuid := p_version_b;
  v_versions jsonb;
  v_snap_a jsonb;
  v_snap_b jsonb;
begin
  select * into v_prod from app.productions where id = p_production_id and user_id = v_uid;
  if not found then
    raise exception using errcode = 'PT404', message = 'NOT_FOUND', detail = 'produção não encontrada nesta conta';
  end if;
  if (v_a is null) <> (v_b is null) then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR',
      detail = 'informe as duas versões (version_a e version_b) ou nenhuma (primeira × última)';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'version_id', v.id, 'version_no', v.version_no, 'parent_version_id', v.parent_version_id,
      'created_at', v.created_at,
      'assessments', (select count(*)::int from app.assessments a
                      where a.version_id = v.id and a.user_id = v.user_id and a.status in ('complete', 'partial')))
      order by v.version_no), '[]'::jsonb)
    into v_versions
  from app.production_versions v where v.production_id = v_prod.id and v.user_id = v_uid and v.status = 'submitted';

  if v_a is null then
    select id into v_a from app.production_versions where production_id = v_prod.id and user_id = v_uid and status = 'submitted' order by version_no asc limit 1;
    select id into v_b from app.production_versions where production_id = v_prod.id and user_id = v_uid and status = 'submitted' order by version_no desc limit 1;
  else
    if v_a = v_b then
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'escolha duas versões diferentes';
    end if;
    if (select count(*) from app.production_versions where id in (v_a, v_b) and production_id = v_prod.id and user_id = v_uid) <> 2 then
      raise exception using errcode = 'PT404', message = 'NOT_FOUND', detail = 'versão não encontrada nesta produção';
    end if;
  end if;

  if v_a is null or v_a = v_b then
    return jsonb_build_object('production_id', v_prod.id, 'task_type', v_prod.task_type,
      'versions', v_versions, 'comparison', null);
  end if;

  v_snap_a := app.version_snapshot(v_a);
  v_snap_b := app.version_snapshot(v_b);
  return jsonb_build_object(
    'production_id', v_prod.id, 'task_type', v_prod.task_type, 'versions', v_versions,
    'comparison', jsonb_build_object(
      'a', v_snap_a, 'b', v_snap_b,
      'methodology_differs', coalesce(
        (v_snap_a -> 'assessment' ->> 'methodology_version') is distinct from (v_snap_b -> 'assessment' ->> 'methodology_version')
        and v_snap_a -> 'assessment' <> 'null'::jsonb and v_snap_b -> 'assessment' <> 'null'::jsonb, false)
    )
  );
end;
$$;

grant execute on function api.compare_revisions(uuid, uuid, uuid) to authenticated;
