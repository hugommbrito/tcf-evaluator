-- Transição do projeto de teste (destino da PoC, e1-report): remove os objetos da PoC do schema
-- public. Roda UMA vez, no projeto de teste, DEPOIS de o hook do Auth apontar para
-- app.custom_access_token_hook (scripts/ops/configure-project.ts) — senão o login para.
-- Mudança remota: só com autorização do proprietário. Nunca roda em produção (lá a PoC não existe).
begin;
drop function if exists public.save_test_assessment(uuid, smallint, smallint);
drop function if exists public.custom_access_token_hook(jsonb);
drop table if exists public.poc_assessments;
commit;
