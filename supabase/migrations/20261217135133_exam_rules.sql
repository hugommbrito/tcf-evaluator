-- COR-07 — prova completa: regras determinísticas do resultado global (PRD §3.3, §5.2; metodologia §2, §5.2).
--
-- api.save_exam_assessment passa a recusar (VALIDATION_ERROR, nada salvo):
--   * linha que cite avaliação feita fora do modo completo: três exercícios independentes nunca viram
--     uma prova completa;
--   * tarefa `not_submitted` (ainda não enviada) com resultado que não seja `indeterminate`: sem o
--     material, não se conclui a nota global (metodologia §2);
--   * tarefa `omitted` (de fato não feita) sem `risk_a1_not_attained = risk`: é condição oficial de risco
--     (FEI, manual p. 22), sinalizada sem zerar.
-- A estimativa global continua sem média, soma ou peso (o serviço não calcula nota). O contrato do MCP e
-- do portal (packages/schemas/src/exam.ts) repete as duas últimas regras; a primeira só o banco conhece.

create or replace function api.save_exam_assessment(p_payload jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := app.check_save_preconditions(p_payload);
  v_request_id uuid := (p_payload ->> 'request_id')::uuid;
  v_hash text := encode(sha256(convert_to(p_payload::text, 'UTF8')), 'hex');
  v_existing jsonb;
  v_session uuid;
  v_session_row app.exam_sessions;
  v_exam uuid := gen_random_uuid();
  v_est jsonb := p_payload -> 'global_estimate';
  v_item jsonb;
  v_receipt app.operation_receipts;
begin
  v_existing := app.existing_receipt('save_exam_assessment', v_request_id, v_hash);
  if v_existing is not null then
    return v_existing;
  end if;
  if jsonb_typeof(p_payload -> 'items') <> 'array' or jsonb_array_length(p_payload -> 'items') <> 3
      or (select array_agg((i ->> 'task_type') order by i ->> 'task_type') from jsonb_array_elements(p_payload -> 'items') i)
         is distinct from array['1', '2', '3'] then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'uma linha para cada tarefa: 1, 2 e 3';
  end if;

  begin
    if p_payload -> 'session_id' is null or jsonb_typeof(p_payload -> 'session_id') = 'null' then
      insert into app.exam_sessions (user_id, mode, status, started_at, submitted_at)
      values (v_uid, 'untimed', 'submitted', now(), now())
      returning id into v_session;
    else
      select * into v_session_row from app.exam_sessions
      where id = (p_payload ->> 'session_id')::uuid and user_id = v_uid;
      if not found then
        raise exception using errcode = 'PT404', message = 'NOT_FOUND', detail = 'sessão não encontrada nesta conta';
      end if;
      -- Sem feedback em simulado em andamento (§5.2).
      if v_session_row.status not in ('submitted', 'expired') then
        raise exception using errcode = 'PT409', message = 'VERSION_CONFLICT', detail = 'a sessão ainda não foi encerrada';
      end if;
      v_session := v_session_row.id;
    end if;

    insert into app.exam_assessments (id, user_id, session_id, methodology_version, schema_version,
      plugin_version, source_kind, model_label, status, global_score, global_score_min, global_score_max,
      global_cefr, global_nclc, global_nclc_min, global_nclc_max, limitations, compliance, summary_md,
      "references")
    values (v_exam, v_uid, v_session, p_payload ->> 'methodology_version', p_payload ->> 'schema_version',
      p_payload ->> 'plugin_version', app.token_source_kind(), p_payload ->> 'model_label',
      p_payload ->> 'status', (v_est ->> 'score')::smallint, (v_est -> 'range' ->> 'min')::smallint,
      (v_est -> 'range' ->> 'max')::smallint, v_est ->> 'cefr', (v_est ->> 'nclc')::smallint,
      (v_est -> 'nclc_range' ->> 'min')::smallint, (v_est -> 'nclc_range' ->> 'max')::smallint,
      coalesce(v_est -> 'limitations', '[]'::jsonb), p_payload -> 'compliance', p_payload ->> 'summary_md',
      coalesce(p_payload -> 'references', '[]'::jsonb));

    for v_item in select value from jsonb_array_elements(p_payload -> 'items') loop
      insert into app.exam_assessment_items (exam_assessment_id, user_id, task_type, assessment_id, missing_reason)
      values (v_exam, v_uid, (v_item ->> 'task_type')::smallint, (v_item ->> 'assessment_id')::uuid,
              v_item ->> 'missing_reason');
    end loop;
    if p_payload ->> 'status' = 'complete'
        and exists (select 1 from app.exam_assessment_items where exam_assessment_id = v_exam and assessment_id is null) then
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'resultado completo exige as três tarefas avaliadas';
    end if;
    -- COR-07: uma prova completa não é a soma de exercícios avulsos (PRD §3.3).
    if exists (select 1 from app.exam_assessment_items i join app.assessments a on a.id = i.assessment_id and a.user_id = i.user_id
               where i.exam_assessment_id = v_exam and a.mode <> 'complete') then
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR',
        detail = 'o resultado global só cita avaliações feitas no modo completo (prova completa), nunca exercícios avulsos';
    end if;
    -- Tarefa ainda não enviada: o material não foi compartilhado, não se conclui a nota global.
    if exists (select 1 from app.exam_assessment_items where exam_assessment_id = v_exam and missing_reason = 'not_submitted')
        and p_payload ->> 'status' <> 'indeterminate' then
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR',
        detail = 'com tarefa ainda não enviada (not_submitted), o resultado global fica indeterminado, sem nota nem faixa';
    end if;
    -- Tarefa de fato não feita: condição oficial de risco de « A1 non atteint » (possibilidade, sem zerar).
    if exists (select 1 from app.exam_assessment_items where exam_assessment_id = v_exam and missing_reason = 'omitted')
        and p_payload -> 'compliance' ->> 'risk_a1_not_attained' is distinct from 'risk' then
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR',
        detail = 'tarefa omitida (omitted) exige risk_a1_not_attained = risk na conformidade';
    end if;

    insert into app.operation_receipts (user_id, operation, request_id, payload_hash, result)
    values (v_uid, 'save_exam_assessment', v_request_id, v_hash,
            jsonb_build_object('session_id', v_session, 'exam_assessment_id', v_exam))
    returning * into v_receipt;
  exception
    when unique_violation then
      v_existing := app.existing_receipt('save_exam_assessment', v_request_id, v_hash);
      if v_existing is not null then
        return v_existing;
      end if;
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'avaliação repetida no resultado global';
    when foreign_key_violation then
      raise exception using errcode = 'PT404', message = 'NOT_FOUND', detail = 'avaliação citada não encontrada nesta conta';
    when check_violation or not_null_violation or invalid_text_representation
        or numeric_value_out_of_range or invalid_parameter_value then
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'dados do resultado global fora do contrato';
  end;

  return app.receipt_json(v_receipt, 'saved');
end;
$$;
