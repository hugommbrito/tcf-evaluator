-- POC-05 — gravação idempotente e audiência do token para o servidor MCP (C-1).
-- Descartável: NÃO é o schema de produção (BE-03/BE-06).

-- 1. save_test_assessment ------------------------------------------------------
-- Gravação idempotente numa única instrução (sem "consultar e depois inserir"):
--   * request_id novo              -> insere e devolve status 'saved'
--   * mesmo request_id e payload   -> devolve o mesmo registro com 'already_saved'
--   * mesmo request_id, payload ≠  -> erro IDEMPOTENCY_CONFLICT (HTTP 409 pelo PostgREST)
-- SECURITY INVOKER: roda com o papel e a RLS do chamador; o titular vem de auth.uid().
create function public.save_test_assessment(p_request_id uuid, p_task smallint, p_score smallint)
returns table (id uuid, task smallint, score smallint, created_at timestamptz, status text)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.poc_assessments;
begin
  if auth.uid() is null then
    raise exception using errcode = 'PT401', message = 'UNAUTHENTICATED';
  end if;

  insert into public.poc_assessments (request_id, task, score)
  values (p_request_id, p_task, p_score)
  on conflict on constraint poc_assessments_user_request_key do nothing
  returning * into v_row;

  if found then
    return query select v_row.id, v_row.task, v_row.score, v_row.created_at, 'saved'::text;
    return;
  end if;

  -- Conflito: a linha já existe (inclusive se gravada por uma requisição concorrente).
  select * into v_row
  from public.poc_assessments a
  where a.user_id = auth.uid() and a.request_id = p_request_id;

  if v_row.task = p_task and v_row.score = p_score then
    return query select v_row.id, v_row.task, v_row.score, v_row.created_at, 'already_saved'::text;
  else
    raise exception using errcode = 'PT409', message = 'IDEMPOTENCY_CONFLICT';
  end if;
end;
$$;

revoke all on function public.save_test_assessment(uuid, smallint, smallint) from public, anon;
grant execute on function public.save_test_assessment(uuid, smallint, smallint) to authenticated;

-- 2. custom_access_token_hook (C-1) ----------------------------------------------
-- O Supabase emite aud = "authenticated" e ignora o parâmetro `resource` (RFC 8707). Para que o
-- servidor MCP possa exigir tokens emitidos para ele, os tokens do servidor OAuth (que trazem
-- client_id) recebem também a URL do servidor MCP no aud. Sessões comuns (portal) não recebem.
-- A URL é derivada do emissor: https://<ref>.supabase.co/auth/v1 -> .../functions/v1/mcp
create function public.custom_access_token_hook(event jsonb)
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

revoke all on function public.custom_access_token_hook(jsonb) from public, anon, authenticated;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
