-- Seed do banco LOCAL, carregado pelo `supabase db reset`. Só dados sintéticos (NFR-04): nunca
-- textos, e-mails ou identificadores reais.

-- Metodologia sintética para o banco local e os testes de integração (BE-06). A metodologia real
-- (1.0.0-rc.1) entra por migration desde o COR-01; no projeto de teste, a sintética foi gravada à mão
-- no passo 3 da transição (runbook), para a fumaça remota.
insert into app.assessment_methodologies (version, reference_set_id, digest, changelog)
values ('0.0.0-test', 'sintetico', repeat('0', 64), 'Metodologia sintética: só banco local e testes.')
on conflict (version) do nothing;
