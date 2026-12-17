-- BE-01 — fundação do banco (ADR-18, ADR-19). Primeira migration do produto.
--
-- 1. Schemas (ADR-19)
--    app  tabelas da aplicação. NÃO é exposto pela Data API (supabase/config.jsonc → api.schemas):
--         nenhum token, nem o emitido ao ChatGPT, lê ou grava tabela diretamente.
--    api  só funções, chamadas pelo servidor MCP e pelo portal; único schema exposto. As funções são
--         SECURITY INVOKER: rodam com o papel de quem chama, e a RLS das tabelas de `app` vale.
--    authenticated recebe USAGE nos dois (as funções de `api` acessam `app` com o papel do chamador).
--    anon não recebe nada.
--
-- 2. Privilégios padrão (ADR-18, N-21 da PoC)
--    O Supabase dá privilégios automáticos a anon e authenticated em objetos novos do `public`
--    (no projeto hospedado, ALL), e o Postgres dá EXECUTE a PUBLIC em toda função nova. Aqui os
--    objetos criados pelas migrations (papel postgres) deixam de ganhar qualquer privilégio
--    automático para PUBLIC, anon e authenticated: globalmente e no `public`. Cada migration concede
--    o mínimo, explicitamente, no próprio objeto.
--    O teste-guarda supabase/tests/database/security_guards.test.sql cria objetos de prova e confere.
--    Limite: padrões de papéis que não controlamos (ex.: supabase_admin) ficam só sob o guarda.

create schema app;
comment on schema app is
  'Tabelas da aplicação. Fora da Data API: acesso só pelas funções do schema api (ADR-19).';

create schema api;
comment on schema api is
  'Funções SECURITY INVOKER chamadas pelo MCP e pelo portal; único schema exposto (ADR-19).';

revoke all on schema app, api from public;
grant usage on schema app, api to authenticated;

-- Global (vale para os schemas app e api, que não têm padrões próprios).
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres revoke all on functions from anon, authenticated;
alter default privileges for role postgres revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres revoke all on sequences from public, anon, authenticated;

-- public: padrões definidos pelo Supabase para o papel postgres.
alter default privileges for role postgres in schema public
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on functions from public, anon, authenticated;
