# Relatório do E2 e do E3 — Corrector integrado, Tracker e portal

> Documento vivo, no estilo do [relatório do E1](e1-report.md). `DONE` só com evidência de teste; dependência humana = `BLOCKED`, com a ação esperada e de quem.
> **Documento público (ADR-11):** contas por pseudônimo; sem e-mails, nomes, project ref, URL do endpoint, IDs reais, conteúdo da baseline privada ou trechos da FEI.
> **Gate:** G1 condicional aprovado pelo proprietário em 16/12/2026 ([decisões](e1-report.md#decisões-do-proprietário-no-e1)). E2 e E3 liberados nos limites abaixo; E4–E7 proibidos.

## Limites definidos pelo proprietário (16/12/2026)

- **Permitido:** COR-01 a COR-08 e TRK-01 a TRK-09, na ordem de dependências; transição do projeto Supabase de **teste** (passos 1 a 9 do [runbook](runbooks/transicao-ambiente-de-teste.md); o passo 0, backup, já tinha sido feito); publicação do `apps/web` no projeto Vercel existente `tcf-poc-web` (mesma URL), com `VITE_OAUTH_REDIRECT_HOSTS=chatgpt.com` e `VITE_PASSWORD_LOGIN=true`; reaplicação no projeto de teste depois de CI verde; pacote de **teste** do plugin em `private/plugins`, só montado e validado.
- **Exige teste real (BLOCKED nesta sessão):** COR-09 e TRK-10; a revisão humana do COR-08.
- **Sempre proibido:** criar produção; ativar serviço pago; publicar ou submeter o plugin; instalar pacote no app do ChatGPT do proprietário; mudar visibilidade ou permissões do GitHub; coletar dados reais; alterar a configuração do login Google; qualquer item do E4 ao E7.
- **Processo por item:** código e testes; `corepack pnpm check` com código de saída 0; `test:db`; `test:integration`; `check:secrets`; commit assinado no `main`; push; CI confirmado.

## Andamento por item

| ID | Status | Evidência / pendência |
|---|---|---|
| Decisões | DONE | G1 condicional e baseline do Corrector registrados no [relatório do E1](e1-report.md#decisões-do-proprietário-no-e1), no `AGENTS.md` e no `BACKLOG.md` |
| Bloco A | DONE (remoto) · BLOCKED (teste real) | Ver [bloco A](#bloco-a--transição-e-publicação-no-projeto-de-teste-16122026). Passos 1 a 9 do runbook no projeto de teste: pgTAP 212/212 no remoto, saúde ok, fumaça OAuth + MCP 19/19. **Teste real no ChatGPT (passo 10): proprietário** |
| COR-01 | TODO | |
| COR-02 | TODO | |
| COR-03 | TODO | |
| COR-04 | TODO | |
| TRK-01 | TODO | |
| TRK-02 | TODO | |
| TRK-03 | TODO | |
| TRK-05 | TODO | |
| TRK-04 | TODO | |
| TRK-06 | TODO | |
| TRK-07 | TODO | |
| TRK-08 | TODO | |
| TRK-09 | TODO | |
| COR-05 | TODO | |
| COR-06 | TODO | |
| COR-07 | TODO | |
| COR-08 | TODO | |
| COR-09 | BLOCKED | Teste real no ChatGPT (proprietário) |
| TRK-10 | BLOCKED | Depende do COR-09 e de teste real no ChatGPT (proprietário) |

## Bloco A — transição e publicação no projeto de teste (16/12/2026)

Autorizado pelo proprietário (passos 1 a 9 do [runbook](runbooks/transicao-ambiente-de-teste.md)). Antes: `main` com CI #36 verde (`f3493c4`); local verde (`check` 0, pgTAP 212/212, integração 73/73).

| # | Passo | Resultado |
|---|---|---|
| 1–2 | Histórico de migrations e migrations do produto | **Já aplicados no início da sessão** (F-01): `migration list --remote` igual ao local (8 migrations do produto, nenhuma da PoC); 14 tabelas em `app`; `db push --dry-run`: "Remote database is up to date". Objetos da PoC ainda no `public`, sem metodologia, 50 clientes OAuth, 40 sessões |
| 3 | Metodologia sintética | `0.0.0-test` gravada (a real entra por migration no COR-01) |
| 4 | Auth e Data API | `configure-project.ts --apply`: redirects só do site de teste (saiu `localhost`), hook em `app.custom_access_token_hook`, Data API só com `api`. Site URL, cadastro fechado, servidor OAuth e DCR já estavam certos. **Login Google intocado** (o script passou a só mexer nele com `--google`). Simulação seguinte: "Nada a mudar"; login de A continua emitindo token |
| 5 | Retirada da PoC | `retire-poc.sql`: `public` com 0 tabelas e 0 funções; `supabase test db --remote` 212/212 (inclui o guarda "public sem tabelas" e os privilégios padrão do hospedado, ADR-18) |
| 6 | Função `mcp` | Deploy do produto (2,5 MB). Segredos: `supabase secrets set` enviou também os segredos locais (F-02); corrigido com `scripts/ops/function-secrets.ts` (só `PORTAL_URL`). Conferido: 401 com `resource_metadata` no endereço do projeto, metadata RFC 9728 com recurso e servidor de autorização do projeto, Origin de navegador recusada (403) |
| 7 | `apps/web` | `scripts/ops/deploy-web.sh` (portado da tag `poc-g0`) no projeto Vercel existente `tcf-poc-web`, mesma URL, `VITE_OAUTH_REDIRECT_HOSTS=chatgpt.com`, `VITE_PASSWORD_LOGIN=true`. A varredura do bundle barrou a primeira tentativa (F-03). Conferido: `/` e `/oauth/consent` com HTTP 200, CSP com o endereço exato do projeto e `frame-ancestors 'none'`, bundle novo (tela de consentimento do produto). `WEB_URL` gravado no `.env.local` |
| 8 | Higiene | `scripts/ops/rotate-test-users.ts --apply`: senhas novas de A e B só no `.env.local` (nova aceita, antiga recusada), sessões encerradas, clientes OAuth apagados (cascata leva autorizações, consentimentos e sessões dos clientes): 0 |
| 9 | Verificação | `supabase test db --remote` 212/212; `health-check.ts --remote` ok (2,7% da cota, 2 usuários, 0 clientes OAuth), depois da correção F-04; **fumaça `scripts/ops/smoke-remote.ts` 19/19** |

**Fumaça remota (19 verificações, usuários sintéticos A e B):** token do cliente OAuth com a audiência do MCP e sessão própria sem ela (ADR-14); Data API sem tabelas, schema `app` recusado e GraphQL fora (ADR-19 no hospedado, E-07); MCP lista as ferramentas; `get_profile`; conceder consentimento com o token do cliente OAuth → 403; sem consentimento → `CONSENT_REQUIRED`; A concede pela sessão própria; `save_assessment` → `saved`; repetição → `already_saved` com o mesmo id; listagem com origem `mcp`; detalhe com o texto idêntico; B não lista nem abre a avaliação de A (MCP e Data API); `delete_production` com confirmação; depois, `NOT_FOUND`. O script desfaz o que criou (produção, consentimento de A revogado, clientes OAuth do teste e sessões).

**Falta (BLOCKED, proprietário):** teste real no ChatGPT (passo 10) — conectar o servidor, aprovar na tela nova com onboarding, salvar, listar, abrir, excluir, voltar horas depois. Instruções no guia de teste do fim da sessão.

## Notas e divergências

Numeradas `F-01`, `F-02`… (o E1 usou `E-01` a `E-11`).

- **F-01 — Passos 1 e 2 da transição já aplicados.** No início da sessão, o projeto de teste já tinha o histórico da PoC marcado como revertido e as 8 migrations do produto aplicadas (tabelas em `app`, funções em `api`), embora o relatório do E1 dissesse que nada remoto tinha mudado. Provavelmente o proprietário seguiu o runbook depois do backup (passo 0). Nada foi refeito: conferido por `migration list`, `db push --dry-run` e contagem de tabelas, e o pgTAP remoto passou.
- **F-02 — `supabase secrets set` envia os segredos locais.** Na CLI 3.6.0, `secrets set NOME=valor --remote` enviou também os três segredos de `edge_runtime.secrets` do `config.jsonc` (feitos para o stack local). Efeito: a função publicada passou a anunciar `127.0.0.1` como recurso e servidor de autorização (o ChatGPT não conseguiria conectar) e aceitaria a Origin do Inspector local. Pego na verificação do passo 6, antes de qualquer uso. Correção: `scripts/ops/function-secrets.ts` (Management API: define só `PORTAL_URL`, remove os nomes só locais e confere). Runbook atualizado para não usar `secrets set`.
- **F-03 — Ref do projeto no bundle.** A varredura do bundle (`check-secrets --bundle`) acusou o valor de `SUPABASE_PROJECT_REF` no JavaScript e no `vercel.json`: o ref é parte da URL do projeto, que vai ao navegador por desenho (no CI o build usa URL local, por isso nunca apareceu). `SUPABASE_PROJECT_REF` entrou na lista do que é público **só no bundle**; nos arquivos versionados continua proibido. `WEB_URL` (endereço do site de teste, público e já citado nos runbooks da PoC) entrou na lista de valores públicos do `.env.local`.
- **F-04 — `db query --remote --read-only` sem acesso às funções de operação.** No hospedado, o modo somente leitura usa um papel que não executa `app.health_snapshot` (só a operação executa), então `health-check.ts --remote` falhava. Correção: no remoto, a consulta vai numa transação `read only` explícita com o papel padrão (conferido: escrita recusada com `25006`); no local continua `--read-only` com o arquivo.
