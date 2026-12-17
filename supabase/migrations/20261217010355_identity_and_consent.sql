-- BE-05 — identidade OAuth, perfil e consentimentos (FR-06, FR-10; ADR-14, ADR-19).
--
-- 1. Hook de token (ADR-14): tokens emitidos pelo servidor OAuth (com client_id) recebem a URL do
--    servidor MCP no `aud`, derivada do emissor; sessões comuns (portal) não recebem e são recusadas
--    pelo MCP. Fica no schema app (fora da Data API); só o Auth executa.
-- 2. Funções do schema api (SECURITY INVOKER; a RLS do BE-04 vale): perfil, meta, consentimentos.
--    Conceder consentimento exige sessão própria; pelo cliente OAuth (ChatGPT), só revogar (ADR-19).
-- Erros: SQLSTATE PTxxx (o PostgREST devolve o HTTP xxx), `message` = código estável da ARCHITECTURE §7
-- e `detail` = texto para o usuário.

-- 1. Hook de audiência ---------------------------------------------------------------------------------

create function app.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  claims jsonb := event -> 'claims';
  issuer text := claims ->> 'iss';
  mcp_resource text;
  aud jsonb;
begin
  if claims ? 'client_id' and issuer like '%/auth/v1' then
    mcp_resource := left(issuer, length(issuer) - length('/auth/v1')) || '/functions/v1/mcp';
    aud := case jsonb_typeof(claims -> 'aud')
      when 'array' then claims -> 'aud'
      when 'string' then jsonb_build_array(claims -> 'aud')
      else '[]'::jsonb
    end;
    if not aud @> jsonb_build_array(mcp_resource) then
      aud := aud || jsonb_build_array(mcp_resource);
    end if;
    claims := jsonb_set(claims, '{aud}', aud);
  end if;
  return jsonb_build_object('claims', claims);
end;
$$;
comment on function app.custom_access_token_hook(jsonb) is
  'ADR-14: acrescenta a URL do MCP ao aud dos tokens com client_id. Ligado no Auth (Management API).';

grant usage on schema app to supabase_auth_admin;
grant execute on function app.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function app.custom_access_token_hook(jsonb) from authenticated;

-- 2. Consentimentos --------------------------------------------------------------------------------------

/** Estado vigente de uma finalidade para o titular do token; sem decisão = não concedido. */
create function app.consent_state(p_purpose text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select jsonb_build_object('purpose', c.purpose, 'granted', c.granted,
              'policy_version', c.policy_version, 'recorded_at', c.recorded_at)
     from app.user_consents c
     where c.user_id = (select auth.uid()) and c.purpose = p_purpose
     order by c.recorded_at desc, c.id desc
     limit 1),
    jsonb_build_object('purpose', p_purpose, 'granted', false, 'policy_version', null, 'recorded_at', null)
  )
$$;

/** Consentimento de armazenamento vigente (usado na transação de gravação, BE-06). */
create function app.has_storage_consent()
returns boolean
language sql
stable
set search_path = ''
as $$
  select (app.consent_state('storage') ->> 'granted')::boolean
$$;

grant execute on function app.consent_state(text), app.has_storage_consent() to authenticated;

-- 3. Funções da API -----------------------------------------------------------------------------------------

create function api.get_profile()
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := app.require_user();
  v_profile jsonb;
begin
  select jsonb_build_object('locale', p.locale, 'target_nclc', p.target_nclc,
           'exam_date', p.exam_date, 'updated_at', p.updated_at)
    into v_profile
  from app.profiles p where p.user_id = v_uid;

  return jsonb_build_object(
    'profile', coalesce(v_profile,
      jsonb_build_object('locale', 'pt-BR', 'target_nclc', null, 'exam_date', null, 'updated_at', null)),
    'consents', jsonb_build_array(app.consent_state('storage'), app.consent_state('analytics'))
  );
end;
$$;
comment on function api.get_profile() is 'Perfil, meta e consentimentos vigentes do titular do token.';

/**
 * Atualização parcial do perfil: só as chaves enviadas mudam; null remove meta ou data.
 * Chaves aceitas: locale, target_nclc (4–10), exam_date (AAAA-MM-DD).
 */
create function api.update_profile(p_patch jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := app.require_user();
  v_key text;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' or p_patch = '{}'::jsonb then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'informe ao menos um campo do perfil';
  end if;
  for v_key in select jsonb_object_keys(p_patch) loop
    if v_key not in ('locale', 'target_nclc', 'exam_date') then
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = format('campo desconhecido: %s', v_key);
    end if;
  end loop;
  if p_patch ? 'locale' and (jsonb_typeof(p_patch -> 'locale') <> 'string'
      or p_patch ->> 'locale' not in ('pt-BR', 'fr', 'en')) then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'idioma inválido';
  end if;
  if p_patch ? 'target_nclc' and jsonb_typeof(p_patch -> 'target_nclc') <> 'null' and (
      jsonb_typeof(p_patch -> 'target_nclc') <> 'number'
      or (p_patch ->> 'target_nclc') !~ '^[0-9]+$'
      or (p_patch ->> 'target_nclc')::int not between 4 and 10) then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'meta NCLC deve ser um inteiro de 4 a 10';
  end if;
  if p_patch ? 'exam_date' and jsonb_typeof(p_patch -> 'exam_date') <> 'null' then
    if jsonb_typeof(p_patch -> 'exam_date') <> 'string'
        or (p_patch ->> 'exam_date') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'data da prova deve ser AAAA-MM-DD';
    end if;
    begin
      perform (p_patch ->> 'exam_date')::date;
    exception when others then
      raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'data da prova inexistente';
    end;
  end if;

  insert into app.profiles (user_id) values (v_uid) on conflict (user_id) do nothing;
  update app.profiles set
    locale = case when p_patch ? 'locale' then p_patch ->> 'locale' else locale end,
    target_nclc = case when p_patch ? 'target_nclc' then (p_patch ->> 'target_nclc')::smallint else target_nclc end,
    exam_date = case when p_patch ? 'exam_date' then (p_patch ->> 'exam_date')::date else exam_date end
  where user_id = v_uid;

  return api.get_profile();
end;
$$;

/**
 * Registra uma decisão de consentimento (histórico append-only). Conceder exige sessão própria
 * (tela de consentimento OAuth ou portal); pelo cliente OAuth, só revogar (ADR-19). A política da
 * tabela repete a regra.
 */
create function api.set_consent(p_purpose text, p_granted boolean, p_policy_version text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := app.require_user();
begin
  if p_purpose is null or p_purpose not in ('storage', 'analytics') then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'finalidade deve ser storage ou analytics';
  end if;
  if p_granted is null then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'informe a decisão (granted)';
  end if;
  if p_policy_version is null or p_policy_version !~ '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$' then
    raise exception using errcode = 'PT422', message = 'VALIDATION_ERROR', detail = 'versão da política inválida';
  end if;
  if p_granted and app.token_is_oauth_client() then
    raise exception using errcode = 'PT403', message = 'FORBIDDEN',
      detail = 'conceder consentimento só pela tela de consentimento ou pelo portal; pelo ChatGPT, só revogar';
  end if;

  insert into app.user_consents (user_id, purpose, granted, policy_version, via)
  values (v_uid, p_purpose, p_granted, p_policy_version, app.token_via());

  return app.consent_state(p_purpose);
end;
$$;

grant execute on function api.get_profile(), api.update_profile(jsonb),
  api.set_consent(text, boolean, text) to authenticated;
