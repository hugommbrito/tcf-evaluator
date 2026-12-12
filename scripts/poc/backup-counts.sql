-- Contagens de referência usadas pelo backup e pelo teste de restauração (POC-14).
-- Somente agregados: nada de e-mail, texto ou token.
select
  (select count(*) from public.poc_assessments) as poc_assessments,
  (select count(distinct user_id) from public.poc_assessments) as poc_owners,
  (select md5(string_agg(id::text || ':' || user_id::text || ':' || task || ':' || score, ',' order by id))
     from public.poc_assessments) as poc_digest,
  (select count(*) from auth.users) as auth_users,
  (select md5(string_agg(id::text, ',' order by id)) from auth.users) as auth_users_digest,
  (select count(*) from auth.identities) as auth_identities,
  (select count(*) from auth.oauth_clients) as oauth_clients,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'poc_assessments') as policies,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname in ('save_test_assessment', 'custom_access_token_hook')) as functions;
