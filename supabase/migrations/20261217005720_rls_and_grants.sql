-- BE-04 — RLS, privilégios e regras do token (ADR-05, ADR-16, ADR-18, ADR-19; ARCHITECTURE §8.1).
--
-- Quem acessa: só `authenticated`, e só por funções SECURITY INVOKER do schema api (o schema app não é
-- exposto pela Data API). Por isso as políticas e privilégios abaixo valem para o papel de quem
-- chama a função: a RLS é a última barreira, mesmo se uma função tiver um erro.
--
-- Regras derivadas do token, aplicadas pelo banco (não pelo código da função):
--   * titular = auth.uid(); nada é lido ou gravado para outro titular;
--   * origem da avaliação (source_kind) e canal do consentimento (via) vêm do token: com client_id
--     (cliente OAuth, como o ChatGPT) = mcp / oauth_client; sem = manual_import / first_party (ADR-16);
--   * conceder consentimento exige sessão própria (first_party); pelo cliente OAuth, só revogar (ADR-19).
-- anon não recebe nada. Sem UPDATE em registro imutável; DELETE só onde o BE-08 precisa.

-- Funções do token ----------------------------------------------------------------------------------

create function app.token_is_oauth_client()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ? 'client_id', false)
$$;
comment on function app.token_is_oauth_client() is
  'Verdadeiro se o token foi emitido pelo servidor OAuth a um cliente (ex.: ChatGPT): tem client_id.';

create function app.token_source_kind()
returns text
language sql
stable
set search_path = ''
as $$
  select case when app.token_is_oauth_client() then 'mcp' else 'manual_import' end
$$;

create function app.token_via()
returns text
language sql
stable
set search_path = ''
as $$
  select case when app.token_is_oauth_client() then 'oauth_client' else 'first_party' end
$$;

/** Titular do token ou erro UNAUTHENTICATED (PostgREST responde 401). */
create function app.require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception using errcode = 'PT401', message = 'UNAUTHENTICATED', detail = 'token sem titular';
  end if;
  return v_uid;
end;
$$;

grant execute on function app.token_is_oauth_client(), app.token_source_kind(), app.token_via(),
  app.require_user() to authenticated;

-- Privilégios mínimos (tabela a tabela) --------------------------------------------------------------

grant select on app.assessment_methodologies to authenticated;
grant select, insert on app.profiles to authenticated;
grant update (locale, target_nclc, exam_date) on app.profiles to authenticated;
grant select, insert on app.user_consents to authenticated;
grant select, insert, delete on app.exam_sessions to authenticated;
grant select, insert, delete on app.productions to authenticated;
grant select, insert on app.production_versions to authenticated;
grant select, insert, delete on app.assessments to authenticated;
grant select, insert on app.identified_errors to authenticated;
grant select, insert, delete on app.exam_assessments to authenticated;
grant select, insert on app.exam_assessment_items to authenticated;
grant select, insert on app.operation_receipts to authenticated;

-- Políticas ------------------------------------------------------------------------------------------

create policy methodologies_read on app.assessment_methodologies
  for select to authenticated using (true);

create policy profiles_own_select on app.profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy profiles_own_insert on app.profiles
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy profiles_own_update on app.profiles
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy user_consents_own_select on app.user_consents
  for select to authenticated using (user_id = (select auth.uid()));
-- Canal derivado do token; cliente OAuth só revoga (ADR-19).
create policy user_consents_own_insert on app.user_consents
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and via = (select app.token_via())
    and (not granted or via = 'first_party')
  );

create policy exam_sessions_own_select on app.exam_sessions
  for select to authenticated using (user_id = (select auth.uid()));
create policy exam_sessions_own_insert on app.exam_sessions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy exam_sessions_own_delete on app.exam_sessions
  for delete to authenticated using (user_id = (select auth.uid()));

create policy productions_own_select on app.productions
  for select to authenticated using (user_id = (select auth.uid()));
create policy productions_own_insert on app.productions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy productions_own_delete on app.productions
  for delete to authenticated using (user_id = (select auth.uid()));

create policy production_versions_own_select on app.production_versions
  for select to authenticated using (user_id = (select auth.uid()));
create policy production_versions_own_insert on app.production_versions
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy assessments_own_select on app.assessments
  for select to authenticated using (user_id = (select auth.uid()));
-- Origem derivada do token (ADR-16).
create policy assessments_own_insert on app.assessments
  for insert to authenticated with check (
    user_id = (select auth.uid()) and source_kind = (select app.token_source_kind())
  );
create policy assessments_own_delete on app.assessments
  for delete to authenticated using (user_id = (select auth.uid()));

create policy identified_errors_own_select on app.identified_errors
  for select to authenticated using (user_id = (select auth.uid()));
create policy identified_errors_own_insert on app.identified_errors
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy exam_assessments_own_select on app.exam_assessments
  for select to authenticated using (user_id = (select auth.uid()));
create policy exam_assessments_own_insert on app.exam_assessments
  for insert to authenticated with check (
    user_id = (select auth.uid()) and source_kind = (select app.token_source_kind())
  );
create policy exam_assessments_own_delete on app.exam_assessments
  for delete to authenticated using (user_id = (select auth.uid()));

create policy exam_assessment_items_own_select on app.exam_assessment_items
  for select to authenticated using (user_id = (select auth.uid()));
create policy exam_assessment_items_own_insert on app.exam_assessment_items
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy operation_receipts_own_select on app.operation_receipts
  for select to authenticated using (user_id = (select auth.uid()));
create policy operation_receipts_own_insert on app.operation_receipts
  for insert to authenticated with check (user_id = (select auth.uid()));
