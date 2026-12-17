-- Contagens e assinaturas de referência do backup e do teste de restauração (BE-09).
-- Só agregados e hashes: nada de e-mail, texto, token ou id legível.
select
  (select count(*) from auth.users) as auth_users,
  (select md5(coalesce(string_agg(id::text, ',' order by id), '')) from auth.users) as auth_users_digest,
  (select count(*) from auth.identities) as auth_identities,
  (select count(*) from auth.oauth_clients) as oauth_clients,
  (select count(*) from auth.oauth_consents) as oauth_consents,
  (select count(*) from app.profiles) as profiles,
  (select count(*) from app.user_consents) as user_consents,
  (select count(*) from app.productions) as productions,
  (select count(*) from app.production_versions) as production_versions,
  (select md5(coalesce(string_agg(id::text || ':' || content_hash, ',' order by id), '')) from app.production_versions) as versions_digest,
  (select count(*) from app.assessments) as assessments,
  (select md5(coalesce(string_agg(id::text || ':' || user_id::text || ':' || coalesce(score::text, '-') || ':' || source_kind, ',' order by id), ''))
     from app.assessments) as assessments_digest,
  (select count(*) from app.identified_errors) as identified_errors,
  (select count(*) from app.exam_sessions) as exam_sessions,
  (select count(*) from app.exam_assessments) as exam_assessments,
  (select count(*) from app.exam_assessment_items) as exam_assessment_items,
  (select count(*) from app.operation_receipts) as operation_receipts,
  (select count(*) from app.deletion_log) as deletion_log,
  (select count(*) from app.assessment_methodologies) as methodologies,
  (select count(*) from pg_policies where schemaname = 'app') as app_policies,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'api') as api_functions;
