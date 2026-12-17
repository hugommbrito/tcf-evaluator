-- COR-03 — coerência nota × CECRL × NCLC no banco (PRD FR-04/FR-05; ARCHITECTURE §6.2; metodologia §5.1).
--
-- O banco não avalia a língua nem inventa nota: confere se a estimativa enviada é coerente com a grade
-- da FEI (manual versão R, p. 25) e com a tabela do IRCC (TCF Canada, Expression écrite, versão de
-- 27/05/2026, p. 2) e recusa o payload incoerente (VALIDATION_ERROR), sem reescrever nada. É a mesma
-- regra de packages/assessment/src/scale.ts (contrato do MCP e do portal); aqui vale também para quem
-- chama a Data API direto.
--   * nível CECRL informado (≠ unknown) = grade da nota; sem nota, um dos níveis cobertos pela faixa;
--   * NCLC segue a faixa quando há faixa (cruzou categorias → faixa de NCLC, nunca ponto), senão a nota;
--     pode ficar nulo (não projetado); notas 0–3 e faixas que começam abaixo de 4 não têm NCLC;
--   * sem nota nem faixa, não há NCLC.

/** Nível CECRL da nota final de EE (FEI, p. 25; 0 = « A1 non atteint », por inferência). */
create function app.fei_cefr(p_score integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_score is null or p_score not between 0 and 20 then null
    when p_score = 0 then 'A1_non_atteint'
    when p_score = 1 then 'A1'
    when p_score <= 5 then 'A2'
    when p_score <= 9 then 'B1'
    when p_score <= 13 then 'B2'
    when p_score <= 17 then 'C1'
    else 'C2'
  end
$$;

/** NCLC da nota final de EE (IRCC, p. 2); nulo para 0–3 (sem equivalência publicada). */
create function app.ircc_nclc(p_score integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_score is null or p_score not between 4 and 20 then null
    when p_score <= 5 then 4
    when p_score = 6 then 5
    when p_score <= 9 then 6
    when p_score <= 11 then 7
    when p_score <= 13 then 8
    when p_score <= 15 then 9
    else 10
  end
$$;

/** Primeiro problema de coerência da estimativa, ou nulo se coerente. Forma e faixas: restrições da tabela. */
create function app.estimate_issue(e jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_score integer;
  v_min integer;
  v_max integer;
  v_cefr text;
  v_nclc integer;
  v_nmin integer;
  v_nmax integer;
  v_exp_nclc integer;
  v_exp_nmin integer;
  v_exp_nmax integer;
  v_basis text;
  v_levels text[];
begin
  if e is null or jsonb_typeof(e) <> 'object' then
    return null;
  end if;
  begin
    v_score := (e ->> 'score')::integer;
    v_min := (e -> 'range' ->> 'min')::integer;
    v_max := (e -> 'range' ->> 'max')::integer;
    v_cefr := nullif(e ->> 'cefr', 'unknown');
    v_nclc := (e ->> 'nclc')::integer;
    v_nmin := (e -> 'nclc_range' ->> 'min')::integer;
    v_nmax := (e -> 'nclc_range' ->> 'max')::integer;
  exception when others then
    return null; -- tipos inválidos: as restrições da tabela recusam
  end;
  if (v_score is not null and v_score not between 0 and 20)
      or (v_min is not null and (v_max is null or v_min not between 0 and 20 or v_max not between 0 and 20 or v_min >= v_max))
      or (v_nclc is not null and v_nmin is not null) then
    return null; -- forma inválida: as restrições da tabela recusam
  end if;

  if v_cefr is not null then
    if v_score is not null then
      if v_cefr is distinct from app.fei_cefr(v_score) then
        return format('nível %s não corresponde à nota %s/20 (grade da FEI: %s)', v_cefr, v_score, app.fei_cefr(v_score));
      end if;
    elsif v_min is not null then
      select array_agg(distinct app.fei_cefr(s)) into v_levels from generate_series(v_min, v_max) as s;
      if not (v_cefr = any (v_levels)) then
        return format('nível %s fora da faixa %s–%s/20', v_cefr, v_min, v_max);
      end if;
    end if;
  end if;

  if v_score is null and v_min is null then
    if v_nclc is not null or v_nmin is not null then
      return 'sem nota nem faixa não há projeção NCLC';
    end if;
    return null;
  end if;

  if v_min is not null then
    v_basis := format('faixa %s–%s/20', v_min, v_max);
    if v_min >= 4 then
      if app.ircc_nclc(v_min) = app.ircc_nclc(v_max) then
        v_exp_nclc := app.ircc_nclc(v_min);
      else
        v_exp_nmin := app.ircc_nclc(v_min);
        v_exp_nmax := app.ircc_nclc(v_max);
      end if;
    end if;
  else
    v_basis := format('nota %s/20', v_score);
    v_exp_nclc := app.ircc_nclc(v_score);
  end if;

  if v_nclc is not null and v_nclc is distinct from v_exp_nclc then
    return format('NCLC %s não corresponde à %s (tabela do IRCC: %s)', v_nclc, v_basis,
      coalesce(v_exp_nclc::text, case when v_exp_nmin is not null then format('faixa %s–%s', v_exp_nmin, v_exp_nmax) else 'sem equivalência' end));
  end if;
  if v_nmin is not null and (v_nmin is distinct from v_exp_nmin or v_nmax is distinct from v_exp_nmax) then
    return format('faixa NCLC %s–%s não corresponde à %s (tabela do IRCC: %s)', v_nmin, v_nmax, v_basis,
      coalesce(case when v_exp_nmin is not null then format('faixa %s–%s', v_exp_nmin, v_exp_nmax) end, v_exp_nclc::text, 'sem equivalência'));
  end if;
  return null;
end;
$$;

grant execute on function app.fei_cefr(integer), app.ircc_nclc(integer), app.estimate_issue(jsonb) to authenticated;

-- As pré-condições de gravação (BE-06, BE-10) passam a conferir a coerência da estimativa.
create or replace function app.check_save_preconditions(p_payload jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := app.require_user();
  v_issue text;
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'payload ausente';
  end if;
  if octet_length(p_payload::text) > 262144 then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'payload grande demais';
  end if;
  if not app.has_storage_consent() then
    raise exception using errcode = 'PT403', message = 'CONSENT_REQUIRED',
      detail = 'o armazenamento não está autorizado nesta conta: nada foi salvo. Ative em Conta, no portal.';
  end if;
  perform app.check_writes_allowed();
  perform app.consume_save_rate();
  if p_payload ->> 'schema_version' is distinct from '0.1.0' then
    raise exception using errcode = 'PT422', message = 'METHOD_UNSUPPORTED', detail = 'versão de contrato não suportada';
  end if;
  if (p_payload ->> 'request_id') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'request_id deve ser um UUID';
  end if;
  if not exists (select 1 from app.assessment_methodologies where version = p_payload ->> 'methodology_version') then
    raise exception using errcode = 'PT422', message = 'METHOD_UNSUPPORTED', detail = 'versão de metodologia desconhecida';
  end if;
  v_issue := app.estimate_issue(coalesce(p_payload -> 'assessment' -> 'estimate', p_payload -> 'global_estimate'));
  if v_issue is not null then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR',
      detail = 'estimativa incoerente com a grade da FEI e a tabela do IRCC: ' || v_issue || '. Nada foi salvo.';
  end if;
  return v_uid;
end;
$$;
