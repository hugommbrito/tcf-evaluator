-- BE-10 — operação sem custo e sem conteúdo (NFR-04/06/08; ARCHITECTURE §11.2, §12):
--   * limite de taxa de gravações por titular (RATE_LIMIT);
--   * pausa transparente de novas gravações quando a capacidade apertar (QUOTA_LIMIT), sem apagar
--     nada e com leitura e exportação liberadas;
--   * retrato de saúde para a operação (tamanho do banco contra a cota do Free, contagens, clientes
--     OAuth), só agregados;
--   * limpeza de clientes OAuth abandonados (registro dinâmico aberto, S-01).
-- Funções de operação não são executáveis por authenticated nem anon.

-- Configuração operacional (chave → valor). Só a operação altera.
create table app.service_settings (
  key text primary key check (key in ('writes_paused', 'save_rate_per_hour')),
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table app.service_settings enable row level security;
grant select on app.service_settings to authenticated;
create policy service_settings_read on app.service_settings for select to authenticated using (true);
insert into app.service_settings (key, value) values ('writes_paused', 'false'), ('save_rate_per_hour', '120');

-- Contador de gravações por titular e janela de uma hora.
create table app.rate_counters (
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket text not null check (bucket in ('save')),
  window_start timestamptz not null,
  count integer not null default 0 check (count >= 0),
  primary key (user_id, bucket, window_start)
);
alter table app.rate_counters enable row level security;
grant select, insert on app.rate_counters to authenticated;
grant update (count) on app.rate_counters to authenticated;
create policy rate_counters_own_select on app.rate_counters
  for select to authenticated using (user_id = (select auth.uid()));
create policy rate_counters_own_insert on app.rate_counters
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy rate_counters_own_update on app.rate_counters
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

/** Pausa de gravações (cota): QUOTA_LIMIT, com orientação de exportar; leituras continuam. */
create function app.check_writes_allowed()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if coalesce((select (value)::text::boolean from app.service_settings where key = 'writes_paused'), false) then
    raise exception using errcode = 'PT503', message = 'QUOTA_LIMIT',
      detail = 'o serviço atingiu o limite de capacidade e pausou novas gravações; consultas e exportação continuam. Nada foi salvo.';
  end if;
end;
$$;

/** Conta uma gravação do titular na janela da hora; acima do limite, RATE_LIMIT. */
create function app.consume_save_rate()
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := app.require_user();
  v_limit integer := coalesce((select (value)::text::integer from app.service_settings where key = 'save_rate_per_hour'), 120);
  v_count integer;
begin
  insert into app.rate_counters as r (user_id, bucket, window_start, count)
  values (v_uid, 'save', date_trunc('hour', now()), 1)
  on conflict (user_id, bucket, window_start) do update set count = r.count + 1
  returning r.count into v_count;
  if v_count > v_limit then
    raise exception using errcode = 'PT429', message = 'RATE_LIMIT',
      detail = 'muitas gravações nesta hora; tente de novo mais tarde com o mesmo request_id';
  end if;
end;
$$;

grant execute on function app.check_writes_allowed(), app.consume_save_rate() to authenticated;

-- As pré-condições de gravação (BE-06) passam a checar pausa e taxa, depois do consentimento.
create or replace function app.check_save_preconditions(p_payload jsonb)
returns uuid
language plpgsql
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
  return v_uid;
end;
$$;

-- Operação ---------------------------------------------------------------------------------------------------

/** Pausa ou retoma novas gravações (cota). Só a operação. */
create function app.set_writes_paused(p_paused boolean)
returns void
language sql
set search_path = ''
as $$
  update app.service_settings set value = to_jsonb(p_paused), updated_at = now() where key = 'writes_paused'
$$;

/**
 * Retrato de saúde, só agregados (nada de e-mail, texto ou id): tamanho do banco contra a cota do
 * Free (500 MB) com faixas 70/85/95%, contagens, clientes OAuth e situação da pausa.
 */
create function app.health_snapshot(p_quota_bytes bigint default 524288000)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with size as (select pg_database_size(current_database()) as bytes)
  select jsonb_build_object(
    'db_bytes', size.bytes,
    'db_quota_bytes', p_quota_bytes,
    'db_usage_pct', round(100.0 * size.bytes / p_quota_bytes, 1),
    'db_status', case when size.bytes >= 0.95 * p_quota_bytes then 'critical'
                      when size.bytes >= 0.85 * p_quota_bytes then 'warn'
                      when size.bytes >= 0.70 * p_quota_bytes then 'notice'
                      else 'ok' end,
    'app_bytes', (select coalesce(sum(pg_total_relation_size(c.oid)), 0) from pg_class c
                  where c.relnamespace = 'app'::regnamespace and c.relkind in ('r', 'i', 't')),
    'users', (select count(*) from auth.users),
    'assessments', (select count(*) from app.assessments),
    'assessments_last_24h', (select count(*) from app.assessments where created_at > now() - interval '24 hours'),
    'oauth_clients', (select count(*) from auth.oauth_clients),
    'oauth_clients_unused', (select count(*) from auth.oauth_clients c
                             where not exists (select 1 from auth.oauth_consents k where k.client_id = c.id)),
    'deletion_log', (select count(*) from app.deletion_log),
    'writes_paused', coalesce((select (value)::text::boolean from app.service_settings where key = 'writes_paused'), false),
    'taken_at', now())
  from size
$$;

/**
 * Remove clientes OAuth registrados (DCR) que nunca obtiveram consentimento e são mais antigos que o
 * limite: o registro dinâmico é aberto (S-01). Só a operação. Devolve quantos saíram.
 */
create function app.purge_unused_oauth_clients(p_older_than interval)
returns integer
language sql
set search_path = ''
as $$
  with d as (
    delete from auth.oauth_clients c
    where c.created_at < now() - p_older_than
      and not exists (select 1 from auth.oauth_consents k where k.client_id = c.id)
      and not exists (select 1 from auth.oauth_authorizations a where a.client_id = c.id and a.status = 'pending'
                      and a.created_at > now() - interval '1 hour')
    returning 1)
  select count(*)::integer from d
$$;

/** Remove janelas de contagem antigas (mais de 2 dias). Só a operação. */
create function app.purge_rate_counters()
returns integer
language sql
set search_path = ''
as $$
  with d as (delete from app.rate_counters where window_start < now() - interval '2 days' returning 1)
  select count(*)::integer from d
$$;
