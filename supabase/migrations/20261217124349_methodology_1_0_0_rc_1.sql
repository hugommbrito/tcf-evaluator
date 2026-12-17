-- COR-01 — metodologia do Corrector no banco (ARCHITECTURE §5.1, §6.2; NFR-09).
--
-- Versão 1.0.0-rc.1: metodologia redistribuível derivada da baseline privada do proprietário
-- (private/corrector-package, conferida pelo SHA256SUMS da pasta; decisão 2 do proprietário em
-- 16/12/2026). Pendente de revisão do proprietário antes de qualquer distribuição.
--
-- digest = SHA-256 do arquivo plugin/skills/tcf-ee-corrector/references/assessment-methodology.md,
-- conferido pelo teste scripts/plugin/skills.test.ts: qualquer mudança no texto exige uma versão nova
-- (as linhas desta tabela são imutáveis). A metodologia sintética 0.0.0-test continua só no seed local
-- e no projeto de teste.
insert into app.assessment_methodologies (version, reference_set_id, digest, changelog)
values (
  '1.0.0-rc.1',
  'fei-manuel-r-2026-11+fei-pages-2026+cecr-vc-2021+ircc-2026-05-27',
  '6b675d7e5e9d54fb1bd50cfd847f6daf57a2d3037cb15cb2d7491a67f03817fc',
  'Metodologia redistribuível derivada da baseline privada (mesmas regras pedagógicas; referências '
  || 'em paráfrase com página, endereço oficial e data; sem documentos oficiais anexos; exemplo de '
  || 'prova da FEI não mantido, ADR-13). Tabelas: escala de notas FEI (manual versão R, p. 25) e '
  || 'NCLC do IRCC (versão de 27/05/2026, p. 2). Pendente de revisão do proprietário.'
);
