-- POC-12 — origem do registro: 'mcp' (gravado por um cliente OAuth, como o ChatGPT) ou
-- 'manual_import' (gravado por sessão comum, como a importação do portal).
-- A origem é derivada do token no banco, nunca informada pelo cliente: só tokens emitidos pelo
-- servidor OAuth trazem `client_id`, e o cliente não tem privilégio de escrita nesta coluna.
-- Registros anteriores a esta migration ficam com NULL ("anterior à marcação").
-- Descartável: o schema de produção (BE-03) terá `source_kind` próprio.

alter table public.poc_assessments
  add column source text
    check (source in ('mcp', 'manual_import'));

alter table public.poc_assessments
  alter column source set default (
    case when coalesce(auth.jwt() ? 'client_id', false) then 'mcp' else 'manual_import' end
  );

comment on column public.poc_assessments.source is
  'Origem derivada do token: mcp (cliente OAuth) ou manual_import (sessão comum). NULL = anterior à marcação.';

-- Privilégios: o SELECT de tabela que `authenticated` já tem cobre a coluna; o INSERT continua
-- restrito a (request_id, task, score), então o cliente não consegue escolher a origem.
