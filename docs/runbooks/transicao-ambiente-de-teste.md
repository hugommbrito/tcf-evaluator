# Runbook — transição do projeto de teste da PoC para o produto (E1)

> Documento público (ADR-11): sem identificadores de projeto, URLs, chaves ou senhas.
> **Cada passo é mudança remota e só roda com autorização do proprietário.** Nada aqui cria produção: o projeto de teste continua sendo de teste, só com dados sintéticos.

## Objetivo

Levar o projeto Supabase de teste (hoje com os objetos da PoC) ao estado do produto, para testar no ChatGPT real o que o E1 testou no stack local: OAuth com a tela de consentimento nova, perfil, consentimentos, gravação, histórico e exclusão.

## Pré-requisitos

- `main` com CI verde; stack local verde (`check`, `test:db`, `test:integration`).
- `.env.local` com `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`, `BACKUP_PASSPHRASE` e `WEB_URL` (endereço onde o `apps/web` vai ficar).
- Versão do PostgREST do projeto anotada (E-07): o comportamento da Data API é conferido no passo 8.

## Passos

| # | Passo | Comando | Verificação | Se der errado |
|---|---|---|---|---|
| 0 | Backup do estado atual (só leitura) | `corepack pnpm backup --remote` | `SHA256SUMS` e `counts.json` gerados. **Feito em 17/12/2026 (UTC):** 14 s; 2 usuários, 63 registros da PoC, 50 clientes OAuth; integridade e descriptografia conferidas | Parar |
| 1 | Marcar as três migrations da PoC como revertidas no histórico (os objetos continuam) | `corepack pnpm exec supabase migration repair --status reverted 20261212184435 20261212223317 20261212233737 --remote --yes` | `supabase migration list --remote` sem as versões da PoC | `migration repair --status applied` nas mesmas versões |
| 2 | Aplicar as migrations do produto | `corepack pnpm exec supabase db push --remote --yes` | `migration list` igual ao local | Restaurar o backup do passo 0 num projeto isolado e comparar; corrigir com migration nova (sem desfazer à mão) |
| 3 | Metodologia sintética do ambiente de teste | `insert into app.assessment_methodologies … ('0.0.0-test', …)` (o mesmo do `supabase/seed.sql`) | `select version from app.assessment_methodologies` | `delete` da linha (sem avaliações ainda) |
| 4 | Auth e Data API do produto: hook em `app.custom_access_token_hook`, Site URL e redirects do `apps/web`, servidor OAuth com DCR, Data API só com `api` | `node scripts/ops/configure-project.ts` (simulação) e depois `--apply` | Simulação sem `~`; login de teste emite token com a audiência do MCP | Reaplicar os valores anteriores mostrados na simulação |
| 5 | Retirar os objetos da PoC (depois do passo 4) | `psql` com `scripts/ops/retire-poc.sql` | `supabase test db --remote` (o guarda "public sem tabelas" passa) | Backup do passo 0 |
| 6 | Publicar a função `mcp` do produto (substitui a da PoC) e os segredos dela | `corepack pnpm exec supabase functions deploy mcp --remote --no-verify-jwt`; `supabase secrets set PORTAL_URL=<WEB_URL>/ --remote` | 401 com `resource_metadata` sem token; metadata RFC 9728 com o endereço do projeto | `functions deploy` da versão anterior (tag `poc-g0` tem a da PoC) |
| 7 | Publicar o `apps/web` (Vercel, ADR-12) com `VITE_OAUTH_REDIRECT_HOSTS=chatgpt.com` e `VITE_PASSWORD_LOGIN=true` (só no teste) | `corepack pnpm build:web` e o deploy | CSP com o endereço do projeto; `/oauth/consent` abre | Publicar a versão anterior |
| 8 | Higiene do ambiente de teste: trocar as senhas dos usuários sintéticos A e B, encerrar as sessões deles, apagar os clientes OAuth da PoC | API de admin / SQL de operação | `ops:health --remote`: clientes OAuth = 0 | — |
| 9 | Verificação remota | `supabase test db --remote`; `node scripts/ops/health-check.ts --remote` | pgTAP verde no remoto; saúde ok | Pausar gravações (`app.set_writes_paused(true)`) e investigar |
| 10 | Teste real no ChatGPT (proprietário) | Reconectar o conector; aprovar na tela nova com onboarding; salvar, listar, abrir, excluir; voltar horas depois (renovação) | Relato do proprietário no `docs/e1-report.md` | — |

Depois do passo 10, o projeto `tcf-poc-web` da Vercel (se não tiver sido reaproveitado no passo 7), os conectores antigos no ChatGPT e o pacote de teste no app desktop saem, como no destino da PoC.
