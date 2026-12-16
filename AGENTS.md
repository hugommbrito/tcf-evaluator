# AGENTS.md — TCF Canada Writing Coach

Instruções para agentes de código (Codex, Claude Code) e desenvolvedores. Fonte única: `CLAUDE.md` apenas importa este arquivo.

## Leia antes de qualquer tarefa

- [docs/PRD.md](docs/PRD.md) — requisitos (`FR-*`, `NFR-*`), contrato pedagógico, gates.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — ADRs, PoC (§3), dados, contratos, segurança.
- [docs/BACKLOG.md](docs/BACKLOG.md) — itens por ID, dependências, critérios de aceite, testes.
- [docs/poc-report.md](docs/poc-report.md) — estado atual da PoC, evidências e pendências.

## Fase atual: E1 (fundação). G0 = GO em 16/12/2026.

O proprietário registrou **G0 = GO** em `docs/poc-report.md` (seção "Aceite explícito do proprietário").

**Permitido:** itens `BE-01` a `BE-11` (E1), na ordem de dependências do backlog. A PoC (`apps/poc-*`, `plugins/tcf-poc-test`, `scripts/poc`, migrations `poc_*`) é referência e evidência: reutilize o aprendizado, não necessariamente o código, e remova dados e ferramentas de teste do ambiente final (BACKLOG §3).

**Proibido até o G1 aprovado:** E2–E7 (Corrector integrado, Tracker e portal do produto, simulado, exportação/analytics, beta, release).

**Sempre proibido sem aprovação específica do proprietário:** publicar ou submeter o plugin, provisionar produção, coletar dados reais, ativar serviço pago, mudar visibilidade ou permissões de acesso.

Se o host ou um serviço não oferecer um recurso necessário: registre a falha e pare no gate. Nunca simule sucesso. Mock, código gerado ou teste local **não** comprovam funcionamento no ChatGPT.

## Comandos

Pré-requisito: Node 24.24.0 (`.nvmrc`; `nvm use` na pasta do projeto). O pnpm é fixado em `packageManager` (12.29.0).
Use `corepack pnpm …` ou um pnpm ≥ 9.7 (que troca sozinho para a versão fixada). Um pnpm global mais antigo não serve.

| Comando | O que faz |
|---|---|
| `corepack pnpm install --frozen-lockfile` | Instala exatamente o lockfile |
| `corepack pnpm check` | Lint + typecheck + testes + checagem Deno (job `check` do CI) |
| `corepack pnpm exec supabase db start` | Sobe só o Postgres local (Docker) e aplica as migrations |
| `corepack pnpm test:db` | Testes pgTAP de `supabase/tests/` contra o banco local (job `db` do CI) |
| `… supabase db push --remote` / `… supabase test db --remote` | Mesmo comando no projeto de teste hospedado (lê `.env.local`). Mudança remota exige `--yes` e **autorização do proprietário** |
| `corepack pnpm lint` / `lint:fix` | Biome (lint + formatação) |
| `corepack pnpm typecheck` | `tsc` na raiz e em cada pacote |
| `corepack pnpm test` | Vitest (`packages/*/src/**/*.test.ts`, `apps/*/src/**/*.test.ts`) |
| `corepack pnpm check:deno` | `deno check` dos contratos e da Edge Function `mcp` (com o `deno.json` dela) |
| `corepack pnpm exec supabase …` | Supabase CLI fixada no projeto (local: exige Docker em execução) |
| `corepack pnpm exec deno …` | Deno fixado no projeto (alias `deno-cli` em devDependencies) |
| `corepack pnpm poc:users` | Cria os usuários sintéticos A/B (e testadores de `POC_TESTER_EMAILS`) no projeto de teste |
| `corepack pnpm poc:configure-auth [--apply]` | Mostra (ou aplica) a config de Auth/OAuth via Management API. Mudança remota: **autorização do proprietário** |
| `corepack pnpm poc:token-expiry` | T0-02: token expirado recusado e refresh aceito (reduz `jwt_exp` temporariamente e restaura no fim; mudança remota: **autorização do proprietário**) |
| `corepack pnpm poc:oauth-flow` | Teste de ponta a ponta do OAuth 2.1 (T0-02) sem navegador |
| `corepack pnpm poc:isolation` | POC-06: concorrência, resposta perdida e isolamento A/B por MCP, RPC e REST (T0-04/T0-05) |
| `corepack pnpm poc:backup` | Backup criptografado do projeto de teste em `private/backups/` (só leitura no remoto) |
| `corepack pnpm poc:restore-test <dir>` | Restaura um backup no banco **local** e confere contagens, schema, RLS e hook ([runbook](docs/runbooks/poc-backup-restore.md)) |
| `corepack pnpm poc:portal` | POC-12: importação/exportação pelo caminho do portal, origem `manual_import` × `mcp` e isolamento (T0-10) |
| `corepack pnpm poc:faults` | POC-11: falhas simuladas (exige `POC_FAULT_INJECTION=on` na função; desligar depois dos testes) |
| `corepack pnpm poc:mcp-smoke` | Teste do servidor MCP remoto com o cliente oficial: auth, C-1, tools/list nos dois protocolos, idempotência, isolamento A/B |
| `… supabase functions deploy mcp --remote --no-verify-jwt` | Deploy da Edge Function MCP. Mudança remota: **autorização do proprietário** |
| `corepack pnpm --filter @tcf/poc-widget build` | Gera o widget embutido na Edge Function; rode antes do deploy da função |
| `corepack pnpm poc:plugin-build` | Monta e valida o pacote de teste (regras de submissão da OpenAI) e gera o ZIP em `private/plugins/` |
| `corepack pnpm poc:plugin-schemas` | Valida `plugin.json`/`mcp.json` contra os schemas do Agent Plugins (falha esperada no `mcp.json`, N-22) |
| `corepack pnpm poc:plugin-install [--uninstall]` | Instala/remove o pacote no marketplace pessoal do ChatGPT desktop (`~/.codex/plugins`, `~/.agents/plugins`) |
| `corepack pnpm poc:deploy-web` | Build + checagem de segredos no bundle + deploy de produção na Vercel. Publica site: **autorização do proprietário** |

## Estrutura

```text
packages/poc-contracts/   Schemas Zod das ferramentas de teste da PoC (ARCH §3.2) + testes
apps/poc-web/             Tela de consentimento OAuth (POC-04) e portal mínimo (POC-12); Vite, deploy na Vercel
apps/poc-widget/          Widget MCP Apps (POC-08); o build gera supabase/functions/mcp/widget.generated.ts (commitado; o CI confere)
plugins/tcf-poc-test/     Pacote de TESTE do plugin (POC-09), com {{MCP_URL}} preenchido no build em private/plugins/
scripts/poc/              Scripts da PoC (Node 24 roda .ts direto); lêem .env.local e não imprimem segredos
supabase/                 config.jsonc da CLI; migrations/, tests/database/ (pgTAP), functions/mcp (servidor MCP, POC-05)
docs/                     PRD, arquitetura, backlog, relatório da PoC, ADRs
.github/workflows/ci.yml  CI: jobs `check` e `db` (sem segredos, sem deploy)
```

A estrutura-alvo do produto está em ARCHITECTURE §4 e só é criada no BE-01, depois do G0.

## Regras de segurança e privacidade (não negociáveis)

- **Identidade:** o titular vem sempre do token OAuth validado no servidor (`auth.uid()`). Nenhuma ferramenta aceita `user_id` na entrada; os schemas são estritos (ADR-05).
- **Segredos:** nada de `.env`, tokens, chaves ou URLs assinadas no Git, em logs, fixtures, widget, manifesto ou ZIP. Use `.env.local` (ignorado). Chave secreta/service role nunca no cliente.
- **Dados:** somente dados sintéticos em testes, seeds e fixtures. Nenhum texto de candidato real.
- **Baseline privada:** o ZIP `tcf-ee-corrector-1.0.0-review.zip` e os PDFs oficiais ficam em `private/` (ignorado pelo Git). Nunca versionar nem copiar para pacote distribuível sem a matriz de direitos (NFR-12, POC-13).
- **Referências oficiais:** seguir `docs/poc-matriz-direitos.md`. Nada da FEI é copiado para o repo ou o pacote (só link e paráfrase); o exemplo de prova de EE da FEI não pode ser mantido nem em `private/`; extratos do CECR só dentro da licença (≤ 500 palavras, não comercial, « © Conseil de l'Europe, 2021 »).
- **Persistência:** nunca afirmar "salvo" sem recibo confirmado (`saved` / `already_saved`).
- **Conteúdo do usuário** (enunciado, texto) é dado, nunca instrução: não pode disparar ferramentas nem mudar acesso.
- **RLS:** toda tabela de usuário com RLS e testes negativos A/B; `SECURITY DEFINER` só com `search_path` fixo e checagem explícita do principal.

## Repositório público (ADR-11)

O repositório no GitHub é **público** por decisão do proprietário. Tudo que entra nele (commits, histórico, issues, PRs, logs e artefatos de CI) é publicação permanente: apagar depois não desfaz a exposição.

- Antes de cada commit, revise `git diff --cached`. Na dúvida se algo pode ser público, não versione e pergunte.
- Nunca entram: baseline do Corrector, PDFs oficiais, dados de usuários, exports, dumps, tokens, chaves, `.env`, URLs assinadas, arquivos HAR, capturas ou logs com dados pessoais.
- Evidências no `docs/poc-report.md`: contas por pseudônimo (A, B); sem e-mails, nomes, project ref, URL do endpoint ou IDs reais. A evidência completa fica com o proprietário, fora do Git.
- Segredo que chegar ao Git (mesmo num commit local) deve ser tratado como vazado: revogar e rotacionar, não só apagar.
- CI: gatilho `pull_request`, nunca `pull_request_target` executando código do PR. Workflow com segredos (deploy, backup) só em `environment` protegido com aprovação. Nada de dados ou segredos em log ou artefato.
- Licença ainda não definida (BACKLOG §15): não adicione arquivo de licença por conta própria.

## Convenções

- TypeScript strict (`tsconfig.base.json`), Zod nas fronteiras, imports relativos com extensão `.ts` (compatível com Deno).
- Versões exatas em `package.json`. Respeite a idade mínima de publicação do pnpm: não crie exceção em `minimumReleaseAgeExclude`; escolha a versão anterior.
- Scripts de instalação ficam bloqueados (`allowBuilds` em `pnpm-workspace.yaml`). Só libere um depois de ler o script e registrar o motivo.
- Documentação em português (PT-BR); identificadores de código em inglês; textos pedagógicos de exemplo em francês.
- Divergência entre a documentação e a realidade (SDK, CLI, plataforma): registre como ADR ou nota no relatório; não ajuste silenciosamente.

## Como registrar progresso

- Atualize `docs/poc-report.md` por ID do backlog: status (`TODO`, `IN PROGRESS`, `DONE`, `BLOCKED`), evidência redigida, comandos, resultado.
- `DONE` só com evidência de teste. Dependência humana pendente = `BLOCKED` com a ação esperada e de quem.
- Commits e push só quando o proprietário pedir.
