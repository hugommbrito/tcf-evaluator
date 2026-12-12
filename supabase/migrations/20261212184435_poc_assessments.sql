-- POC-03 — tabela mínima da PoC (ARCHITECTURE §3.2).
-- Descartável: NÃO é o schema de produção (BE-03). Será removida antes do produto.
--
-- Regras:
--   * O titular (user_id) vem sempre do token (auth.uid()), nunca do cliente (ADR-05).
--   * O cliente só pode informar request_id, task e score; id, user_id e created_at
--     são preenchidos pelo banco (privilégio de INSERT por coluna).
--   * Leitura e inserção apenas do próprio titular (RLS). Sem UPDATE nem DELETE: registro imutável.
--   * Nada é exposto ao papel anon. Grants explícitos (auto_expose_new_tables = false).

create table public.poc_assessments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  request_id uuid not null,
  task smallint not null check (task in (1, 2, 3)),
  score smallint not null check (score between 0 and 20),
  created_at timestamptz not null default now(),
  constraint poc_assessments_user_request_key unique (user_id, request_id)
);

comment on table public.poc_assessments is
  'PoC E0 (descartável): avaliação sintética de teste. Não usar em produção.';

-- Listagem própria ordenada e paginação estável (ARCHITECTURE §5.1).
create index poc_assessments_user_created_idx
  on public.poc_assessments (user_id, created_at desc, id);

alter table public.poc_assessments enable row level security;

-- Grants mínimos: começa do zero e libera só o necessário.
revoke all on table public.poc_assessments from public, anon, authenticated;
grant select on table public.poc_assessments to authenticated;
grant insert (request_id, task, score) on table public.poc_assessments to authenticated;

create policy poc_assessments_select_own
  on public.poc_assessments
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy poc_assessments_insert_own
  on public.poc_assessments
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);
