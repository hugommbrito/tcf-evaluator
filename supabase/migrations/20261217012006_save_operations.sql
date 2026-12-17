-- BE-06 — gravação confiável (FR-07, FR-19, NFR-02; ARCHITECTURE §7.1).
--
-- api.save_assessment / api.save_exam_assessment: uma transação por chamada; tudo ou nada.
--   1. titular do token; consentimento de armazenamento vigente, checado DENTRO da transação (N-24):
--      sem ele, CONSENT_REQUIRED e nada é gravado;
--   2. validação essencial no servidor (a Data API aceita chamada direta, sem o Zod do MCP): versões,
--      vínculo, tarefa, metodologia, trechos dos erros ancorados no texto (índices UTF-16);
--   3. idempotência por (titular, operação, request_id) com hash canônico do payload (jsonb normaliza
--      chaves e espaços): mesmo payload → mesmo recibo (already_saved); outro payload → conflito.
--      Corrida entre chamadas iguais: a gravação roda num bloco protegido e o recibo é a última
--      inserção; quem perde a corrida pela chave do recibo desfaz o bloco e devolve o recibo vencedor;
--   4. origem derivada do token (ADR-16) e conferida pela política da tabela.
-- api.get_operation_receipt: consulta o recibo antes de tentar de novo (resposta perdida).

-- Fatia de texto em índices UTF-16 (JavaScript), fim exclusivo; null se o índice cortar um caractere.
create function app.utf16_slice(p_text text, p_start integer, p_end integer)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_result text;
begin
  if p_start < 0 or p_end <= p_start then
    return null;
  end if;
  -- Sem caracteres fora do plano básico, UTF-16 e code points coincidem.
  if p_text !~ '[\U00010000-\U0010FFFF]' then
    if p_end > length(p_text) then
      return null;
    end if;
    return substr(p_text, p_start + 1, p_end - p_start);
  end if;
  with units as (
    select c, ord,
      sum(case when ascii(c) > 65535 then 2 else 1 end) over (order by ord) as u_end
    from regexp_split_to_table(p_text, '') with ordinality as t(c, ord)
  ), spans as (
    select c, ord, u_end - case when ascii(c) > 65535 then 2 else 1 end as u_start, u_end from units
  )
  select case
      when not exists (select 1 from spans where u_start = p_start) then null
      when not exists (select 1 from spans where u_end = p_end) then null
      else (select string_agg(c, '' order by ord) from spans where u_start >= p_start and u_end <= p_end)
    end
    into v_result;
  return v_result;
end;
$$;

grant execute on function app.utf16_slice(text, integer, integer) to authenticated;

-- Recibo no formato do contrato (packages/schemas Receipt).
create function app.receipt_json(r app.operation_receipts, p_status text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('operation', r.operation, 'request_id', r.request_id,
    'status', p_status, 'created_at', r.created_at, 'result', r.result)
$$;

grant execute on function app.receipt_json(app.operation_receipts, text) to authenticated;

/** Recibo existente para (titular, operação, request_id): já salvo ou conflito de payload. */
create function app.existing_receipt(p_operation text, p_request_id uuid, p_hash text)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  r app.operation_receipts;
begin
  select * into r from app.operation_receipts
  where user_id = (select auth.uid()) and operation = p_operation and request_id = p_request_id;
  if not found then
    return null;
  end if;
  if r.payload_hash <> p_hash then
    raise exception using errcode = 'PT409', message = 'IDEMPOTENCY_CONFLICT',
      detail = 'este request_id já foi usado com outro conteúdo; para uma gravação nova, gere outro request_id';
  end if;
  return app.receipt_json(r, 'already_saved');
end;
$$;

grant execute on function app.existing_receipt(text, uuid, text) to authenticated;

/** Pré-condições comuns: titular, consentimento, tamanho, versões e metodologia. */
create function app.check_save_preconditions(p_payload jsonb)
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := app.require_user();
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
  if p_payload ->> 'schema_version' is distinct from '0.1.0' then
    raise exception using errcode = 'PT422', message = 'METHOD_UNSUPPORTED', detail = 'versão de contrato não suportada';
  end if;
  if (p_payload ->> 'request_id') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'request_id deve ser um UUID';
  end if;
  if not exists (select 1 from app.assessment_methodologies where version = p_payload ->> 'methodology_version') then
    raise exception using errcode = 'PT422', message = 'METHOD_UNSUPPORTED', detail = 'versão de metodologia desconhecida';
  end if;
  return v_uid;
end;
$$;

grant execute on function app.check_save_preconditions(jsonb) to authenticated;

-- api.save_assessment ------------------------------------------------------------------------------------

create function api.save_assessment(p_payload jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := app.check_save_preconditions(p_payload);
  v_request_id uuid := (p_payload ->> 'request_id')::uuid;
  v_hash text := encode(sha256(convert_to(p_payload::text, 'UTF8')), 'hex');
  v_existing jsonb;
  v_task smallint;
  v_link jsonb := p_payload -> 'link';
  v_input jsonb := p_payload -> 'input';
  v_a jsonb := p_payload -> 'assessment';
  v_est jsonb := p_payload -> 'assessment' -> 'estimate';
  v_text text := p_payload -> 'input' ->> 'original_text';
  v_production uuid;
  v_version uuid;
  v_version_no integer;
  v_assessment uuid := gen_random_uuid();
  v_prod app.productions;
  v_ver app.production_versions;
  v_receipt app.operation_receipts;
  v_error jsonb;
  v_ordinal integer := 0;
begin
  v_existing := app.existing_receipt('save_assessment', v_request_id, v_hash);
  if v_existing is not null then
    return v_existing;
  end if;

  if jsonb_typeof(p_payload -> 'task_type') <> 'number' or (p_payload ->> 'task_type') !~ '^[123]$' then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'tarefa deve ser 1, 2 ou 3';
  end if;
  v_task := (p_payload ->> 'task_type')::smallint;
  if v_text is null or btrim(v_text) = '' then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'texto original ausente';
  end if;
  if v_a ->> 'status' not in ('complete', 'partial') then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'status da avaliação deve ser complete ou partial';
  end if;

  begin
    case v_link ->> 'kind'
      when 'new' then
        insert into app.productions (user_id, task_type, prompt_text, prompt_origin, source_documents)
        values (v_uid, v_task, v_input ->> 'prompt_text', v_input ->> 'prompt_origin',
                coalesce(v_input -> 'source_documents', '[]'::jsonb))
        returning id into v_production;
        v_version_no := 1;
        insert into app.production_versions (user_id, production_id, version_no, original_text,
          part_boundaries, status, submitted_at)
        values (v_uid, v_production, 1, v_text, nullif(v_input -> 'part_boundaries', 'null'::jsonb), 'submitted', now())
        returning id into v_version;

      when 'revision' then
        -- Revisões concorrentes da mesma produção numeram em sequência: lock consultivo da transação
        -- (SELECT ... FOR UPDATE exigiria UPDATE em productions, que authenticated não tem).
        perform pg_advisory_xact_lock(hashtextextended('production:' || (v_link ->> 'production_id'), 0));
        select * into v_prod from app.productions
        where id = (v_link ->> 'production_id')::uuid and user_id = v_uid;
        if not found then
          raise exception using errcode = 'PT404', message = 'NOT_FOUND', detail = 'produção não encontrada nesta conta';
        end if;
        if v_prod.task_type <> v_task
            or v_prod.prompt_text is distinct from v_input ->> 'prompt_text'
            or v_prod.source_documents <> coalesce(v_input -> 'source_documents', '[]'::jsonb) then
          raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR',
            detail = 'a revisão precisa da mesma tarefa, enunciado e documentos da produção; para outro enunciado, salve como exercício novo';
        end if;
        select coalesce(max(version_no), 0) + 1 into v_version_no
        from app.production_versions where production_id = v_prod.id;
        v_production := v_prod.id;
        insert into app.production_versions (user_id, production_id, parent_version_id, version_no,
          original_text, part_boundaries, status, submitted_at)
        values (v_uid, v_production, (v_link ->> 'parent_version_id')::uuid, v_version_no, v_text,
                nullif(v_input -> 'part_boundaries', 'null'::jsonb), 'submitted', now())
        returning id into v_version;

      when 'reevaluation' then
        select * into v_ver from app.production_versions
        where id = (v_link ->> 'version_id')::uuid and user_id = v_uid;
        if not found then
          raise exception using errcode = 'PT404', message = 'NOT_FOUND', detail = 'versão não encontrada nesta conta';
        end if;
        select * into v_prod from app.productions where id = v_ver.production_id;
        if v_ver.status <> 'submitted' or v_prod.task_type <> v_task
            or v_ver.content_hash <> encode(sha256(convert_to(v_text, 'UTF8')), 'hex') then
          raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR',
            detail = 'a reavaliação precisa do mesmo texto e da mesma tarefa da versão; texto mudado é revisão';
        end if;
        v_production := v_prod.id;
        v_version := v_ver.id;
        v_version_no := v_ver.version_no;

      else
        raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'vínculo deve ser new, revision ou reevaluation';
    end case;

    insert into app.assessments (id, user_id, version_id, methodology_version, schema_version,
      plugin_version, source_kind, model_label, mode, status, score, score_min, score_max, cefr, nclc,
      nclc_min, nclc_max, limitations, compliance, word_counts, criteria, sections, corrected, improved,
      "references")
    values (v_assessment, v_uid, v_version, p_payload ->> 'methodology_version',
      p_payload ->> 'schema_version', p_payload ->> 'plugin_version', app.token_source_kind(),
      v_a ->> 'model_label', p_payload ->> 'mode', v_a ->> 'status',
      (v_est ->> 'score')::smallint, (v_est -> 'range' ->> 'min')::smallint,
      (v_est -> 'range' ->> 'max')::smallint, v_est ->> 'cefr', (v_est ->> 'nclc')::smallint,
      (v_est -> 'nclc_range' ->> 'min')::smallint, (v_est -> 'nclc_range' ->> 'max')::smallint,
      coalesce(v_est -> 'limitations', '[]'::jsonb), v_a -> 'compliance', v_a -> 'word_counts',
      coalesce(v_a -> 'criteria', '[]'::jsonb), coalesce(v_a -> 'sections', '[]'::jsonb),
      nullif(v_a -> 'corrected', 'null'::jsonb), nullif(v_a -> 'improved', 'null'::jsonb),
      coalesce(v_a -> 'references', '[]'::jsonb));

    for v_error in select value from jsonb_array_elements(coalesce(v_a -> 'errors', '[]'::jsonb)) loop
      if app.utf16_slice(v_text, (v_error -> 'span' ->> 'start')::int, (v_error -> 'span' ->> 'end')::int)
          is distinct from v_error ->> 'original' then
        raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR',
          detail = format('o erro %s não corresponde ao trecho do texto original (índices UTF-16)', v_ordinal);
      end if;
      insert into app.identified_errors (user_id, assessment_id, ordinal, category_code, kind,
        span_start, span_end, original, correction, explanation, rule_reference, secondary_tags)
      values (v_uid, v_assessment, v_ordinal, v_error ->> 'category_code', v_error ->> 'kind',
        (v_error -> 'span' ->> 'start')::int, (v_error -> 'span' ->> 'end')::int, v_error ->> 'original',
        v_error ->> 'correction', v_error ->> 'explanation', v_error ->> 'rule_reference',
        coalesce(array(select jsonb_array_elements_text(v_error -> 'secondary_tags')), '{}'));
      v_ordinal := v_ordinal + 1;
    end loop;

    -- O recibo é a última inserção: numa corrida com o mesmo request_id, a chave dele decide.
    insert into app.operation_receipts (user_id, operation, request_id, payload_hash, result)
    values (v_uid, 'save_assessment', v_request_id, v_hash, jsonb_build_object(
      'production_id', v_production, 'version_id', v_version, 'version_no', v_version_no,
      'assessment_id', v_assessment))
    returning * into v_receipt;
  exception
    when unique_violation then
      -- Corrida perdida: o bloco foi desfeito; devolve o recibo de quem gravou primeiro.
      v_existing := app.existing_receipt('save_assessment', v_request_id, v_hash);
      if v_existing is not null then
        return v_existing;
      end if;
      raise exception using errcode = 'PT409', message = 'VERSION_CONFLICT', detail = 'gravação concorrente; tente de novo';
    when foreign_key_violation then
      raise exception using errcode = 'PT404', message = 'NOT_FOUND', detail = 'registro vinculado não encontrado nesta conta';
    when check_violation or not_null_violation or invalid_text_representation
        or numeric_value_out_of_range or datetime_field_overflow or invalid_parameter_value then
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'dados da avaliação fora do contrato';
  end;

  return app.receipt_json(v_receipt, 'saved');
end;
$$;
comment on function api.save_assessment(jsonb) is
  'Grava versão, avaliação e erros numa transação idempotente (§7.1). Exige consentimento de armazenamento.';

-- api.save_exam_assessment --------------------------------------------------------------------------------

create function api.save_exam_assessment(p_payload jsonb)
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

-- api.get_operation_receipt ---------------------------------------------------------------------------------

create function api.get_operation_receipt(p_operation text, p_request_id uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := app.require_user();
  r app.operation_receipts;
begin
  select * into r from app.operation_receipts
  where user_id = v_uid and operation = p_operation and request_id = p_request_id;
  if not found then
    raise exception using errcode = 'PT404', message = 'NOT_FOUND',
      detail = 'nenhuma gravação com este request_id nesta conta: não foi salvo';
  end if;
  return app.receipt_json(r, 'already_saved');
end;
$$;

grant execute on function api.save_assessment(jsonb), api.save_exam_assessment(jsonb),
  api.get_operation_receipt(text, uuid) to authenticated;
