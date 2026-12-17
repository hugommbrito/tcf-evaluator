-- Seed do banco LOCAL, carregado pelo `supabase db reset`. Só dados sintéticos (NFR-04): nunca
-- textos, e-mails ou identificadores reais.

-- Metodologia sintética para o banco local e os testes de integração (BE-06). Nunca vai para o
-- projeto hospedado: a metodologia real entra por migration de release no COR-01 (E2).
insert into app.assessment_methodologies (version, reference_set_id, digest, changelog)
values ('0.0.0-test', 'sintetico', repeat('0', 64), 'Metodologia sintética: só banco local e testes.')
on conflict (version) do nothing;
