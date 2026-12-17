-- BE-08 — exclusão, revogação e exportação (FR-16, NFR-05; ARCHITECTURE §8.2).
--
--   api.delete_assessment / api.delete_production: exclusão definitiva com confirmação explícita.
--     Resultado global que use uma avaliação excluída é excluído junto (nunca fica citando registro
--     apagado nem recalcula média). Recibos das gravações excluídas também saem: uma retentativa antiga
--     não pode responder "already_saved" para algo que não existe mais.
--   api.delete_account: só com sessão própria (ADR-19) e confirmação reforçada; apaga o usuário do Auth,
--     e a cascata leva dados, sessões, refresh tokens e autorizações OAuth (o ChatGPT perde o acesso).
--   api.export_my_data: tudo do titular em JSON versionado, para guardar antes de excluir.
--   app.deletion_log: registro mínimo (titular, escopo, id, data) para reaplicar exclusões depois de
--     um restore de backup (BE-09). Sem conteúdo; expurgado após a retenção dos backups.

create table app.deletion_log (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  scope text not null check (scope in ('assessment', 'production', 'exam_assessment', 'account')),
  target_id uuid not null,
  deleted_at timestamptz not null default now()
);
comment on table app.deletion_log is
  'Exclusões feitas pelos titulares, para reaplicar depois de um restore (BE-09). Sem conteúdo. Expurgo após a retenção dos backups.';
create index deletion_log_deleted_at_idx on app.deletion_log (deleted_at);
alter table app.deletion_log enable row level security;
-- Sem políticas nem privilégios: só funções SECURITY DEFINER e a operação leem e escrevem.

/** Registra uma exclusão do titular do token. SECURITY DEFINER: o titular não lê nem altera o log. */
create function app.log_deletion(p_scope text, p_target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception using errcode = 'PT401', message = 'UNAUTHENTICATED', detail = 'token sem titular';
  end if;
  insert into app.deletion_log (user_id, scope, target_id) values (v_uid, p_scope, p_target);
end;
$$;
revoke all on function app.log_deletion(text, uuid) from public;
grant execute on function app.log_deletion(text, uuid) to authenticated;

grant delete on app.operation_receipts to authenticated;
create policy operation_receipts_own_delete on app.operation_receipts
  for delete to authenticated using (user_id = (select auth.uid()));

/**
 * Exclui resultados globais (e seus recibos), registra no log e apaga sessões não cronometradas que
 * ficaram vazias. Devolve os ids excluídos.
 */
create function app.delete_exam_assessments(p_ids uuid[])
returns uuid[]
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := app.require_user();
  v_sessions uuid[];
  v_id uuid;
begin
  if p_ids is null or cardinality(p_ids) = 0 then
    return '{}';
  end if;
  select array_agg(distinct session_id) into v_sessions
  from app.exam_assessments where id = any(p_ids) and user_id = v_uid;
  delete from app.operation_receipts
  where user_id = v_uid and operation = 'save_exam_assessment' and (result ->> 'exam_assessment_id')::uuid = any(p_ids);
  delete from app.exam_assessments where id = any(p_ids) and user_id = v_uid;
  foreach v_id in array p_ids loop
    perform app.log_deletion('exam_assessment', v_id);
  end loop;
  delete from app.exam_sessions s
  where s.id = any(coalesce(v_sessions, '{}')) and s.user_id = v_uid and s.mode = 'untimed'
    and not exists (select 1 from app.exam_assessments e where e.session_id = s.id)
    and not exists (select 1 from app.productions p where p.session_id = s.id);
  return p_ids;
end;
$$;
grant execute on function app.delete_exam_assessments(uuid[]) to authenticated;

create function app.require_confirmation(p_confirm boolean)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_confirm is not true then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR',
      detail = 'exclusão definitiva exige confirmação explícita do usuário (confirm: true)';
  end if;
end;
$$;
grant execute on function app.require_confirmation(boolean) to authenticated;

-- api.delete_assessment ----------------------------------------------------------------------------------

create function api.delete_assessment(p_assessment_id uuid, p_confirm boolean)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := app.require_user();
  v_exams uuid[];
begin
  perform app.require_confirmation(p_confirm);
  if not exists (select 1 from app.assessments where id = p_assessment_id and user_id = v_uid) then
    raise exception using errcode = 'PT404', message = 'NOT_FOUND', detail = 'avaliação não encontrada nesta conta';
  end if;
  select coalesce(array_agg(distinct exam_assessment_id), '{}') into v_exams
  from app.exam_assessment_items where assessment_id = p_assessment_id and user_id = v_uid;
  perform app.delete_exam_assessments(v_exams);

  delete from app.operation_receipts
  where user_id = v_uid and operation = 'save_assessment' and (result ->> 'assessment_id')::uuid = p_assessment_id;
  delete from app.assessments where id = p_assessment_id and user_id = v_uid;
  perform app.log_deletion('assessment', p_assessment_id);

  return jsonb_build_object('kind', 'assessment', 'id', p_assessment_id, 'assessments_removed', 1,
    'exam_assessments_removed', to_jsonb(v_exams));
end;
$$;

-- api.delete_production ----------------------------------------------------------------------------------

create function api.delete_production(p_production_id uuid, p_confirm boolean)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := app.require_user();
  v_assessments uuid[];
  v_exams uuid[];
begin
  perform app.require_confirmation(p_confirm);
  if not exists (select 1 from app.productions where id = p_production_id and user_id = v_uid) then
    raise exception using errcode = 'PT404', message = 'NOT_FOUND', detail = 'produção não encontrada nesta conta';
  end if;
  select coalesce(array_agg(a.id), '{}') into v_assessments
  from app.assessments a join app.production_versions v on v.id = a.version_id
  where v.production_id = p_production_id and a.user_id = v_uid;
  select coalesce(array_agg(distinct exam_assessment_id), '{}') into v_exams
  from app.exam_assessment_items where assessment_id = any(v_assessments) and user_id = v_uid;
  perform app.delete_exam_assessments(v_exams);

  delete from app.operation_receipts
  where user_id = v_uid and operation = 'save_assessment' and (result ->> 'production_id')::uuid = p_production_id;
  -- Cascata: versões → avaliações → erros.
  delete from app.productions where id = p_production_id and user_id = v_uid;
  perform app.log_deletion('production', p_production_id);

  return jsonb_build_object('kind', 'production', 'id', p_production_id,
    'assessments_removed', cardinality(v_assessments), 'exam_assessments_removed', to_jsonb(v_exams));
end;
$$;

-- api.export_my_data ----------------------------------------------------------------------------------------

create function api.export_my_data()
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := app.require_user();
begin
  return jsonb_build_object(
    'format', 'tcf-canada-writing-coach-export',
    'version', '0.1.0',
    'exported_at', now(),
    'notice', 'Cópia dos seus dados para guardar. Notas são estimativas pedagógicas de treino, não resultados oficiais.',
    'profile', api.get_profile() -> 'profile',
    'consent_history', coalesce((
      select jsonb_agg(jsonb_build_object('purpose', purpose, 'granted', granted,
               'policy_version', policy_version, 'via', via, 'recorded_at', recorded_at) order by recorded_at)
      from app.user_consents where user_id = v_uid), '[]'::jsonb),
    'assessments', coalesce((
      select jsonb_agg(api.get_assessment(a.id) order by a.created_at, a.id)
      from app.assessments a where a.user_id = v_uid and a.status in ('complete', 'partial')), '[]'::jsonb),
    'exam_assessments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'exam_assessment_id', e.id, 'session_id', e.session_id, 'status', e.status,
        'global_score', e.global_score, 'global_score_min', e.global_score_min, 'global_score_max', e.global_score_max,
        'global_cefr', e.global_cefr, 'global_nclc', e.global_nclc, 'global_nclc_min', e.global_nclc_min,
        'global_nclc_max', e.global_nclc_max, 'limitations', e.limitations, 'compliance', e.compliance,
        'summary_md', e.summary_md, 'references', e."references", 'methodology_version', e.methodology_version,
        'source_kind', e.source_kind, 'created_at', e.created_at,
        'items', (select jsonb_agg(jsonb_build_object('task_type', i.task_type, 'assessment_id', i.assessment_id,
                    'missing_reason', i.missing_reason) order by i.task_type)
                  from app.exam_assessment_items i where i.exam_assessment_id = e.id))
        order by e.created_at, e.id)
      from app.exam_assessments e where e.user_id = v_uid), '[]'::jsonb)
  );
end;
$$;

-- api.delete_account ---------------------------------------------------------------------------------------

/**
 * Exclui a conta e todos os dados do titular. SECURITY DEFINER (apaga o usuário do Auth), com
 * checagem explícita do principal: só sessão própria (nunca o token de um cliente OAuth, ADR-19) e
 * confirmação digitada. A cascata leva dados, sessões, refresh tokens e autorizações OAuth.
 */
create function api.delete_account(p_confirmation text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception using errcode = 'PT401', message = 'UNAUTHENTICATED', detail = 'token sem titular';
  end if;
  if app.token_is_oauth_client() then
    raise exception using errcode = 'PT403', message = 'FORBIDDEN',
      detail = 'a exclusão da conta só pode ser feita pelo próprio titular na página da conta';
  end if;
  if p_confirmation is distinct from 'EXCLUIR MINHA CONTA' then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR',
      detail = 'para confirmar, digite exatamente: EXCLUIR MINHA CONTA';
  end if;
  insert into app.deletion_log (user_id, scope, target_id) values (v_uid, 'account', v_uid);
  delete from auth.users where id = v_uid;
  return jsonb_build_object('kind', 'account', 'deleted', true);
end;
$$;
revoke all on function api.delete_account(text) from public;

grant execute on function api.delete_assessment(uuid, boolean), api.delete_production(uuid, boolean),
  api.export_my_data(), api.delete_account(text) to authenticated;

-- Operação (só postgres / service role; nunca authenticated) -----------------------------------------------

/**
 * Reaplica, num banco restaurado de backup, as exclusões registradas depois do snapshot (BE-09).
 * O log vem do banco em uso antes do restore (runbook). Idempotente.
 */
create function app.reapply_deletions(p_since timestamptz)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  r app.deletion_log;
  v_count integer := 0;
begin
  for r in select * from app.deletion_log where deleted_at >= p_since order by deleted_at, id loop
    case r.scope
      when 'account' then
        delete from auth.users where id = r.user_id;
      when 'production' then
        delete from app.exam_assessments e where e.user_id = r.user_id and exists (
          select 1 from app.exam_assessment_items i join app.assessments a on a.id = i.assessment_id
          join app.production_versions v on v.id = a.version_id
          where i.exam_assessment_id = e.id and v.production_id = r.target_id);
        delete from app.operation_receipts where user_id = r.user_id and (result ->> 'production_id')::uuid = r.target_id;
        delete from app.productions where id = r.target_id and user_id = r.user_id;
      when 'assessment' then
        delete from app.exam_assessments e where e.user_id = r.user_id and exists (
          select 1 from app.exam_assessment_items i where i.exam_assessment_id = e.id and i.assessment_id = r.target_id);
        delete from app.operation_receipts where user_id = r.user_id and (result ->> 'assessment_id')::uuid = r.target_id;
        delete from app.assessments where id = r.target_id and user_id = r.user_id;
      when 'exam_assessment' then
        delete from app.operation_receipts where user_id = r.user_id and (result ->> 'exam_assessment_id')::uuid = r.target_id;
        delete from app.exam_assessments where id = r.target_id and user_id = r.user_id;
    end case;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

/** Expurgo do log de exclusões depois da retenção dos backups (30 dias proposto, NFR-05). */
create function app.purge_deletion_log(p_older_than interval)
returns integer
language sql
set search_path = ''
as $$
  with d as (delete from app.deletion_log where deleted_at < now() - p_older_than returning 1)
  select count(*)::integer from d
$$;
