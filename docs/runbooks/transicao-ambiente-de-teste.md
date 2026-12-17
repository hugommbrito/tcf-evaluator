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

**Executado em 16/12/2026 (bloco A do E2/E3, com autorização do proprietário).** Evidência e divergências (F-01 a F-04) em [docs/e2e3-report.md](../e2e3-report.md#bloco-a--transição-e-publicação-no-projeto-de-teste-16122026). A coluna "Comando" já traz o procedimento corrigido.

| # | Passo | Comando | Verificação | Se der errado |
|---|---|---|---|---|
| 0 | Backup do estado atual (só leitura) | `corepack pnpm backup --remote` | `SHA256SUMS` e `counts.json` gerados. **Feito em 17/12/2026 (UTC):** 14 s; 2 usuários, 63 registros da PoC, 50 clientes OAuth; integridade e descriptografia conferidas | Parar |
| 1 | Marcar as três migrations da PoC como revertidas no histórico (os objetos continuam) | `corepack pnpm exec supabase migration repair --status reverted 20261212184435 20261212223317 20261212233737 --remote --yes` | `supabase migration list --remote` sem as versões da PoC. **Já estava feito no início da sessão (F-01)** | `migration repair --status applied` nas mesmas versões |
| 2 | Aplicar as migrations do produto | `corepack pnpm exec supabase db push --remote --yes` | `migration list` igual ao local. **Já estava feito (F-01)**; `db push --dry-run`: "Remote database is up to date" | Restaurar o backup do passo 0 num projeto isolado e comparar; corrigir com migration nova (sem desfazer à mão) |
| 3 | Metodologia sintética do ambiente de teste | `supabase db query --remote --yes "insert into app.assessment_methodologies … ('0.0.0-test', …) on conflict do nothing"` (o mesmo do `supabase/seed.sql`) | `select version from app.assessment_methodologies` → `0.0.0-test` | `delete` da linha (sem avaliações ainda) |
| 4 | Auth e Data API do produto: hook em `app.custom_access_token_hook`, Site URL e redirects do `apps/web` (sem `localhost`), servidor OAuth com DCR, Data API só com `api`. **Sem tocar no login Google** (`--google` só com aprovação do proprietário) | `node scripts/ops/configure-project.ts` (simulação) e depois `--apply` | Simulação seguinte: "Nada a mudar"; login de teste emite token | Reaplicar os valores anteriores mostrados na simulação |
| 5 | Retirar os objetos da PoC (depois do passo 4) | `supabase db query --remote --yes -f scripts/ops/retire-poc.sql` | `public` sem tabelas e funções; `supabase test db --remote` (o guarda "public sem tabelas" passa) | Backup do passo 0 |
| 6 | Publicar a função `mcp` do produto (substitui a da PoC) e o segredo dela | `corepack pnpm exec supabase functions deploy mcp --remote --yes --no-verify-jwt`; `node scripts/ops/function-secrets.ts --apply` (define `PORTAL_URL` e remove os segredos só locais). **Não usar `supabase secrets set`**: ele envia também os segredos locais do `config.jsonc` (F-02) | 401 com `resource_metadata` sem token; metadata RFC 9728 com o endereço do projeto; Origin de navegador recusada (403) | `functions deploy` da versão anterior (tag `poc-g0` tem a da PoC) |
| 7 | Publicar o `apps/web` (Vercel, ADR-12) com `VITE_OAUTH_REDIRECT_HOSTS=chatgpt.com` e `VITE_PASSWORD_LOGIN=true` (só no teste) | `bash scripts/ops/deploy-web.sh` (build, varredura do bundle e deploy no projeto existente `tcf-poc-web`) | CSP com o endereço do projeto; `/oauth/consent` abre | Publicar a versão anterior (`vercel rollback` no painel) |
| 8 | Higiene do ambiente de teste: trocar as senhas dos usuários sintéticos A e B (só no `.env.local`), encerrar as sessões deles, apagar os clientes OAuth da PoC | `node scripts/ops/rotate-test-users.ts --apply` | Senha nova aceita e antiga recusada; `ops:health --remote`: clientes OAuth = 0 | — |
| 9 | Verificação remota | `supabase test db --remote --yes`; `node scripts/ops/health-check.ts --remote`; `node scripts/ops/smoke-remote.ts` | pgTAP verde no remoto; saúde ok; fumaça (OAuth + MCP com A; B não vê A; Data API só com funções) verde | Pausar gravações (`app.set_writes_paused(true)`) e investigar |
| 10 | Teste real no ChatGPT (proprietário) | Reconectar o conector; aprovar na tela nova com onboarding; salvar, listar, abrir, excluir; voltar horas depois (renovação) | Relato do proprietário no `docs/e2e3-report.md` | — |

## Reaplicar depois de uma mudança (ao longo do E2/E3)

Depois de CI verde de um item que mude o banco, a função `mcp` ou o `apps/web`:

```sh
corepack pnpm exec supabase db push --remote --yes          # se houver migration nova
corepack pnpm exec supabase functions deploy mcp --remote --yes --no-verify-jwt
bash scripts/ops/deploy-web.sh                              # se o apps/web mudou
corepack pnpm exec supabase test db --remote --yes
node scripts/ops/smoke-remote.ts
```

Depois do passo 10, os conectores antigos no ChatGPT e o pacote de teste da PoC no app desktop saem, como no destino da PoC. O projeto `tcf-poc-web` da Vercel foi reaproveitado no passo 7.
