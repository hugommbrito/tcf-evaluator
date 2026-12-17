-- Contagens e assinaturas de referência do backup e do teste de restauração (BE-09).
-- Só agregados e hashes: nada de e-mail, texto, token ou id legível.
-- Genérico: conta as tabelas que existirem em app e public (estado da PoC ou do produto) e as tabelas
-- de identidade do auth. As consultas a tabelas que podem não existir são dinâmicas (query_to_xml) e
-- só rodam se a tabela existir; assim o mesmo arquivo serve ao projeto antes e depois da transição.
with tabelas as (
  select n.nspname as esquema, c.relname as tabela
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind in ('r', 'p')
    and (n.nspname in ('app', 'public')
      or (n.nspname = 'auth'
        and c.relname in ('users', 'identities', 'oauth_clients', 'oauth_consents', 'oauth_authorizations')))
),
contagens as (
  select esquema || '.' || tabela as nome,
    (xpath('/row/n/text()',
      query_to_xml(format('select count(*) as n from %I.%I', esquema, tabela), false, true, '')))[1]::text::bigint as n
  from tabelas
)
select (select jsonb_object_agg(nome, n) from contagens)
  || jsonb_build_object(
    'auth.users#digest',
      (select md5(coalesce(string_agg(id::text, ',' order by id), '')) from auth.users),
    'app.production_versions#digest',
      case when to_regclass('app.production_versions') is not null then (xpath('/row/d/text()', query_to_xml(
        $q$select md5(coalesce(string_agg(id::text || ':' || content_hash, ',' order by id), '')) as d
           from app.production_versions$q$, false, true, '')))[1]::text end,
    'app.assessments#digest',
      case when to_regclass('app.assessments') is not null then (xpath('/row/d/text()', query_to_xml(
        $q$select md5(coalesce(string_agg(id::text || ':' || user_id::text || ':' || coalesce(score::text, '-')
             || ':' || source_kind, ',' order by id), '')) as d from app.assessments$q$, false, true, '')))[1]::text end,
    'app#policies', (select count(*) from pg_policies where schemaname = 'app'),
    'api#functions', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                      where n.nspname = 'api')
  ) as counts;
