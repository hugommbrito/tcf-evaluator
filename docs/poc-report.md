# Relatório G0 — PoC técnica (E0)

> Documento vivo, no modelo do BACKLOG §2.2. `DONE` só com evidência; dependência humana = `BLOCKED`.
> **Documento público (ADR-11):** contas por pseudônimo; sem e-mails, nomes, project ref, URL do endpoint, IDs reais ou capturas com dados pessoais.
> **Decisão G0: GO**, registrada pelo proprietário em 16/12/2026 (ver "Aceite explícito do proprietário"). E1 liberado; E2–E7 seguem bloqueados até o G1.

## Resumo executivo (12/12/2026)

- **O que a PoC já provou, com testes automatizados contra o projeto real:** servidor MCP remoto em Streamable HTTP (protocolos 2025-11-25 e 2026-07-28), OAuth 2.1 completo com Supabase Auth (descoberta, DCR, PKCE, consentimento, refresh, token expirado e adulterado recusados), audiência do token amarrada ao servidor MCP (C-1 resolvido), gravação atômica e idempotente sob concorrência e com resposta perdida, isolamento total entre usuários por MCP, RPC e REST, widget MCP Apps servido e validado, portal alternativo com importação/exportação, backup criptografado e restauração testados, custo zero.
- **Confirmado no ChatGPT real (conta A, Plus, 16/12/2026):** conexão com OAuth e login humano, gravação e leitura entre conversas, widget renderizado, falhas tratadas sem falso "salvo". O ChatGPT grava **sem pedir confirmação**.
- **Também confirmado (16/12/2026):** o pacote com Skill funciona no app desktop, com leitura da referência (T0-07), e uma **conta pessoal independente de um amigo** usa o mesmo serviço sem ver os dados de A (T0-08), o que era o risco crítico.
- **Conta B era Free** (Chat): o servidor funcionou num plano que a documentação diz não ter extensões de plugin.
- **Decisão do proprietário (16/12/2026): GO**, com a política de referências aceita e os riscos residuais aceitos.
- **Recomendação:** GO — **aceita pelo proprietário.**

## Decisão recomendada

**Recomendação: GO** (16/12/2026), **aceita pelo proprietário**. Todos os 12 testes T0 aprovados. As regras abaixo foram definidas antes dos testes do host e ficam como registro: o resultado caiu na primeira linha.

| Resultado dos testes no ChatGPT | Recomendação |
|---|---|
| Conta A (Plus) conecta com OAuth, grava e lê em conversa nova (T0-03); widget renderiza ou o texto basta (T0-06); nenhum falso "salvo" e a UX de confirmação é aceita (T0-09); Skill + MCP funcionam juntos (T0-07); conta B independente instala e usa (T0-08); política de referências aceita (T0-11) | **GO** |
| A funciona, mas B só funciona com plano pago, ou a Skill só funciona pelo app desktop, ou o widget não renderiza | **GO condicional:** beta restrito (ex.: só contas pagas), instruções nas descrições das ferramentas sem Skill, ou texto + portal (alternativas da ARCHITECTURE §3.3). Cada mudança de requisito exige aceite específico do proprietário |
| O Plus não conecta MCP customizado com OAuth, ou nenhuma conta pessoal independente consegue usar | **NO-GO** do caminho plugin; avaliar portal manual + correção independente (alternativa 5 da ARCHITECTURE §3.3) mediante novo aceite |

## Checklist G0 (BACKLOG §2.1)

| Critério | Situação |
|---|---|
| MCP remoto responde via Streamable HTTP; Inspector lista e valida os contratos | ✅ T0-01 |
| OAuth funciona em ChatGPT real; não autenticado/expirado/forjado bloqueado | ✅ T0-02 |
| A registra uma avaliação sintética; a mesma linha é recuperada em conversa nova | ✅ T0-03 |
| B não lê nem altera dados de A por nenhum caminho testado | ✅ T0-04 |
| Retry e timeout não duplicam; conflito de payload rejeitado | ✅ T0-05 |
| Widget renderiza dentro da superfície alvo e existe fallback textual | ✅ T0-06 |
| Skill + MCP + referência de teste funcionam no pacote instalado | ✅ T0-07 |
| B instala e opera em conta pessoal independente; restrições de plano registradas | ✅ T0-08 (conta B: plano Free) |
| Confirmações de escrita observadas; recusa sem falso "salvo"; comportamento aceito | ✅ T0-09 (sem confirmação no host; aceito pelo proprietário) |
| Portal alternativo funciona para consulta/importação manual | ✅ T0-10 |
| Direitos e acessibilidade das referências com solução aprovada | ✅ T0-11 (política aceita em 16/12/2026; ADR-13) |
| Só serviços gratuitos e plano de backup viável; riscos residuais aceitos | ✅ T0-12 (riscos aceitos em 16/12/2026) |
| GO registrado com evidência e data | ✅ 16/12/2026 |

## Evidência consolidada

Bateria completa rodada em **2026-12-13T00:37Z** (12/12 à noite no horário local), commit `f226867`, contra o projeto de teste. O CI não rodou nesse commit (subiu no mesmo push do `132cbf8`, e o GitHub roda só no último commit do push); o `132cbf8`, que contém o mesmo código e mais este relatório, passou no CI.

| Verificação | Comando | Resultado |
|---|---|---|
| Lint, tipos, testes unitários, `deno check` | `corepack pnpm check` | 40/40 unitários, sem erros |
| Banco (pgTAP) local | `corepack pnpm test:db` | 51/51 |
| Banco (pgTAP) no projeto remoto | `supabase test db --remote` | 51/51 |
| OAuth 2.1 de ponta a ponta | `poc:oauth-flow` | 18/18 |
| Token expirado e renovação | `poc:token-expiry` | 6/6 (jwt_exp temporário de 60 s, restaurado para 3600 s) |
| Servidor MCP com cliente oficial | `poc:mcp-smoke` | 19/19 |
| Concorrência, resposta perdida, isolamento | `poc:isolation` | 23/23 |
| Falhas simuladas (T0-09, lado do servidor) | `poc:faults` | 8/8 |
| Portal: importação/exportação | `poc:portal` | 13/13 |
| Pacote de teste do plugin | `poc:plugin-build` | 27/27 |
| Backup e restauração | `poc:backup`, `poc:restore-test` | backup 17 s; restauração conferida em 50 s |

## Cabeçalho

| Campo | Valor |
|---|---|
| Data | 12/12/2026 (E0 executado no mesmo dia; bateria consolidada em 2026-12-13T00:37Z) |
| Commits | `2fcdcec` (documentos v1.0) … `f226867` (evidência consolidada); CI verde no último commit de cada push desde o POC-01, exceto um, corrigido no push seguinte (widget desatualizado, pego pela verificação do POC-08) |
| Ambiente | Local: macOS 27.2.1, Apple Silicon (arm64). CI: GitHub Actions `ubuntu-latest` |
| Versões fixadas | Node 24.24.0 · pnpm 12.29.0 · TypeScript 7.0.2 · Deno 2.9.9 · Supabase CLI 3.6.0 · Zod 4.6.7 · Vitest 5.1.2 · Biome 2.6.10 |
| SDK MCP | `@modelcontextprotocol/server` 2.5.0 + `@supabase/server` 1.10.0 + `@supabase/middleware` 1.0.0 na Edge Function (fixados em `supabase/functions/mcp/deno.json`); `@modelcontextprotocol/client` 2.5.0 nos scripts |
| Contas A/B (pseudônimos), planos e superfícies | A: ChatGPT Plus (web), com a opção "Add custom MCP server" disponível (N-13). B: a definir; o proprietário pode criar uma conta Free, mas Free não tem extensões de plugin pela documentação (C-4) |
| Endpoint e configuração | Supabase: projeto Free de teste `tcf-poc` em `ca-central-1` (ref redigido), criado em 12/12/2026. Tela de consentimento: projeto `tcf-poc-web` na Vercel Hobby (ADR-12). Servidor MCP: Edge Function `mcp` no projeto de teste (URL redigida), edge-runtime v1.81.0 |

## Andamento por item

| ID | Status | Evidência / pendência |
|---|---|---|
| POC-01 | DONE | Workspace pnpm, TS strict, Biome, Vitest, `supabase init`, `AGENTS.md` + `CLAUDE.md`, `.env.example` sem valores, `.gitignore` (segredos, `private/`, dumps, HAR). `corepack pnpm check` local: lint limpo, typecheck ok, 30 testes ok, `deno check` ok. CI run #1 no GitHub (12/12/2026): `install --frozen-lockfile`, lint, typecheck, test e `check:deno` verdes em 21 s. Repositório público por decisão do proprietário (ADR-11, N-11); configuração do GitHub feita pelo proprietário (N-12). SDK escolhido no POC-02; a versão é fixada quando a dependência entrar (POC-05). |
| POC-02 | DONE | Pesquisa documental concluída: seção [POC-02](#poc-02--pesquisa-documental-12122026). Documentação não prova capacidade de conta: lacunas que só o teste real resolve estão em §2.5 (C-1, C-4). Nenhum serviço ativado. |
| POC-03 | DONE | Migration `poc_assessments`: titular vindo do token, INSERT só nas colunas `request_id`/`task`/`score`, RLS de leitura/inserção própria, sem UPDATE/DELETE, nada para `anon`; `auto_expose_new_tables: false` (N-07). 25 testes pgTAP (estrutura e privilégios, A grava e lê só o próprio, unique por titular, limites de tarefa/nota, A não grava em nome de B nem define `created_at`, B não vê A, mesmo `request_id` permitido em outro titular, token sem `sub` bloqueado, `anon` bloqueado) passando no local, no CI (job `db`) e no **projeto remoto**. Projeto Free `tcf-poc` criado em `ca-central-1` com autorização do proprietário (12/12/2026); migration aplicada com `supabase db push --remote`; `supabase test db --remote`: 25/25. Verificação pós-teste (somente leitura): 0 linhas e 0 usuários residuais, pgTAP não fica instalado, `anon` sem SELECT, `authenticated` só com SELECT, RLS ativa. JWKS do Auth com chave ES256 (assimétrica), requisito do `withSupabase`. Usuários A/B sintéticos existem só dentro da transação de teste. O projeto preexistente da organização não foi alterado. |
| POC-04 | DONE | Tela de consentimento (`apps/poc-web`) na Vercel com CSP, `frame-ancestors 'none'`, `no-referrer`, `noindex` e texto não confiável tratado como texto; build conferido contra vazamento de segredos. Config de Auth aplicada via Management API (12/12/2026): Site URL, cadastro aberto desligado, servidor OAuth 2.1 + DCR, `/oauth/consent`, Google, e **hook de token do C-1**. `poc:oauth-flow` **18/18** (descoberta, DCR, PKCE, consentimento, verificador errado e código reutilizado recusados, assinatura ES256, token adulterado, refresh, negação) e, com o hook, `aud = ["authenticated", "<projeto>/functions/v1/mcp"]`. Achados: sem CIMD; sem `iss` no redirect (ChatGPT usará `/connector/oauth/{callback_id}`); `offline_access` anunciado; a decisão de consentimento exige consultar o pedido antes. **Token expirado:** `poc:token-expiry` 6/6 — token de 60 s aceito, depois recusado (`INVALID_JWT`), refresh emite token novo aceito com a audiência do MCP, `jwt_exp` restaurado. **Cliente MCP real:** o ChatGPT (conta A, Plus) descobriu o servidor de autorização, registrou-se por DCR, abriu a tela de consentimento da PoC e concluiu o login humano com o usuário sintético A (relato do proprietário, 16/12/2026, seções 1–3 do [guia](runbooks/poc-teste-chatgpt.md)). **Pendente, sem bloquear o G0:** login Google real (testador pré-cadastrado). |
| POC-05 | DONE | Edge Function `mcp` (Streamable HTTP, sem estado, `verify_jwt = false`) com `save_test_assessment` (RPC idempotente) e `get_test_assessments` (leitura com RLS); schemas estritos dos contratos compartilhados com Node, `outputSchema` e anotações (`readOnlyHint`, `idempotentHint`, `destructiveHint`, `openWorldHint`). Camadas: Origin (403 fora da lista), `withOAuthProtectedResource` (RFC 9728 + `WWW-Authenticate`), `withSupabase` exigindo emissor do projeto e audiência do MCP (C-1). **Evidência (12/12/2026):** sem token → 401 com `resource_metadata`; metadata aponta o servidor de autorização; Origin estranha → 403; token inválido → 401; função inexistente → 404 "Requested function was not found". `poc:mcp-smoke` **13/13** com o cliente oficial: protocolo 2025-11-25 (legacy) e 2026-07-28 (auto) negociados, tools/list com anotações e schemas fechados, `saved` → `already_saved` com o mesmo id, `IDEMPOTENCY_CONFLICT`, `user_id` forjado rejeitado, B não vê A, mesmo `request_id` em B sem conflito, sessão comum do portal recusada (C-1). **MCP Inspector 2.19.0 (CLI)**: `tools/list --strict` sem problemas de portabilidade e `tools/call get_test_assessments` com `structuredContent`. 42 testes pgTAP passando no local, no CI e no remoto. |
| POC-06 | DONE | `poc:isolation` **23/23** contra o projeto de teste (12/12/2026). **Idempotência:** 6 chamadas MCP simultâneas com o mesmo `request_id` → 1 `saved` + 5 `already_saved`, mesmo id, 1 linha; 10 RPC simultâneas → 1 `saved`, mesmo id; corrida com 5 notas diferentes → 1 vence e 4 recebem `IDEMPOTENCY_CONFLICT` (HTTP 409), 1 linha. **Resposta perdida:** repetição após resposta descartada devolve o mesmo id com `already_saved`; requisição abortada no meio do caminho tinha gravado e a retentativa recuperou o registro (`already_saved`, 1 linha). **Isolamento (token OAuth e sessão comum de B):** REST por id de A e sem filtro não devolvem linhas de A; insert com `user_id` escolhido, update e delete na linha de A → 403; linha de A intacta; RPC de B com o `request_id` de A grava linha própria; hook de token não é chamável pela API (403); anônimo com chave publicável → 401 em leitura e RPC; token de B com `sub` de A → 401 no REST e `INVALID_JWT` no MCP. Achado: N-20. |
| POC-07 | DONE | Conta A (ChatGPT Plus, web): servidor adicionado por "Add custom MCP server" com OAuth, ferramentas descobertas, gravação de avaliação sintética numa conversa e leitura do mesmo registro numa conversa nova, conferido no portal com origem "ChatGPT (MCP)" (relato do proprietário, 16/12/2026, seções 1–3 do [guia](runbooks/poc-teste-chatgpt.md)). |
| POC-08 | DONE | **Feito (12/12/2026):** widget MCP Apps (`apps/poc-widget`, Vite + `@modelcontextprotocol/ext-apps` 2.0.4) como HTML único de 206 KiB (55 KiB gzip), embutido na Edge Function; recurso `ui://tcf/poc-v1.html` (`text/html;profile=mcp-app`, CSP sem domínios externos, borda), ligado a `get_test_assessments` por `_meta.ui.resourceUri`; o texto continua como fallback. O widget recebe o resultado do host (`ontoolresult`), valida com o mesmo contrato do servidor, exibe como texto (sem `innerHTML`) e atualiza pelo host (`callServerTool`), sem rede nem credenciais. Build barra segredos, URL do projeto e assets externos; o CI confere que o arquivo gerado está em dia. **Evidência:** `poc:mcp-smoke` 19/19 (recurso listado e lido com o MIME certo, CSP vazia, sem credenciais, fallback textual); MCP Inspector `--app-info`: `hasApp: true`, `resourceUri`, `resourceMimeType`, `prefersBorder`. **ChatGPT Web:** widget renderizado na listagem em conversa nova e botão "Atualizar" funcionando (relato do proprietário, 16/12/2026, seções 1–3 do [guia](runbooks/poc-teste-chatgpt.md)). |
| POC-09 | DONE | **Feito (12/12/2026):** pacote de teste `tcf-poc-test` 0.1.0, com identidade separada do produto (`plugins/tcf-poc-test/`, URL do MCP preenchida no build): `plugin.json` (Agent Plugins 1.0.0 + `extensions.com.openai.interface`), `mcp.json` (um servidor `streamable-http`, auth OAuth com cliente DCR e escopos `openid email offline_access`), Skill `tcf-poc-registro` com `agents/openai.yaml` (invocação implícita no CHAT, dependência do MCP) e referência sintética com código de verificação (`REF-TCF-7Q4X`) para provar a leitura da referência; logo e ícone SVG quadrados. `poc:plugin-build` **27/27** contra as regras da tabela de erros de submissão da OpenAI (nome, limites de texto da submissão final, categoria, autor, imagens, frontmatter, `openai.yaml`, identidade `plugin:skill`, ZIP com uma raiz, 4,5 KiB e 13 entradas, sem segredos). Schemas oficiais: `plugin.json` PASS; `mcp.json` FAIL pelo formato da própria OpenAI (N-22). Instalado no marketplace pessoal do app desktop (`poc:plugin-install`). **App desktop (relato do proprietário, 16/12/2026, seções 4–5 do [guia](runbooks/poc-teste-chatgpt.md)):** pacote instalado pelo Plugins Directory a partir do marketplace pessoal, autenticação OAuth concluída; os quatro pedidos passaram: ativação implícita e por menção, leitura da referência (respostas terminadas com o código `REF-TCF-7Q4X`), caso-limite recusado sem ferramenta e pedido fora de escopo sem ativar o plugin. Modo usado no app desktop: **Chat** (informado pelo proprietário). |
| POC-10 | DONE | Conta B: conta ChatGPT pessoal independente de um amigo adicionou o mesmo servidor, autenticou com o usuário sintético B, gravou e leu os próprios registros e **não** viu os de A (relato do proprietário, 16/12/2026, seções 4–5 do [guia](runbooks/poc-teste-chatgpt.md)). **Plano da conta B: Free** (informado pelo proprietário; a documentação diz que o Free não tem extensões de plugin, mas o servidor MCP customizado funcionou). |
| POC-11 | DONE | **Preparado (12/12/2026):** (1) falhas simuladas só para teste na Edge Function, ligadas pelo segredo `POC_FAULT_INJECTION=on` (desligado por padrão) e acionadas por `request_id` reservados: `fa11fa11-…` falha antes de gravar; `c0ffee00-…` grava e simula a perda da resposta na primeira vez. (2) Todo erro de gravação traz aviso explícito de "NÃO confirmado como salvo" e o registro recuperável no formato do portal (`poc-import-0.1`). (3) Skill de teste 0.2.0: em recusa, falha ou falta de resposta, dizer "não salvo", mostrar o JSON e oferecer nova tentativa com o mesmo `request_id`. **Evidência automatizada:** `poc:faults` **8/8** — antes do commit: erro retryable, aviso, JSON válido no contrato do portal, nada gravado; depois do commit: erro retryable, registro existe, retentativa → `already_saved` com o mesmo id, sem duplicar; request_id comum normal. Regressão: `poc:mcp-smoke` 19/19, `poc:isolation` 23/23. **Rodada no ChatGPT (relato do proprietário, 16/12/2026, seções 1–3 do [guia](runbooks/poc-teste-chatgpt.md)):** C1–C3, C5–C8 passaram; **nenhuma confirmação de escrita foi pedida** — o ChatGPT grava direto, ao contrário do que a documentação descreve; por isso C4 (negar a confirmação) não se aplica e "Sempre permitir" não aparece. O proprietário aceitou esse comportamento ("não é um problema"). Falhas simuladas desligadas em 16/12/2026 (`POC_FAULT_INJECTION` removido; conferido: `request_id` reservado volta a gravar normalmente). Implicações em C-5 e N-24. |
| POC-12 | DONE | **Feito (12/12/2026):** portal mínimo no `poc-web` (Vercel): login (senha ou Google), lista dos próprios registros com a origem, importação de JSON e exportação no mesmo formato; sem IA. Formato versionado `poc-import-0.1` no pacote de contratos (registros estritos: titular, id, data ou origem no arquivo são recusados; até 50 registros e 100 KB; 10 testes unitários). A importação reaproveita a RPC idempotente. Migration `poc_assessment_source`: coluna `source` derivada do token no banco (`mcp` se o token tem `client_id`, senão `manual_import`), sem privilégio de escrita para o cliente; 5 testes pgTAP (51 no total, local e remoto). **Evidência:** `poc:portal` **13/13** pelo mesmo caminho da página (sessão por senha, contrato, RPC, RLS): arquivos com `user_id`, origem forjada ou versão errada recusados sem gravar nada; importação, reimportação sem duplicar e conflito; origem `manual_import`; exportação reimportada só com `already_saved`; B não vê A; gravação com token OAuth aparece como `mcp`. Regressão após a migration: `poc:oauth-flow` 18/18, `poc:mcp-smoke` 19/19, `poc:isolation` 23/23. **Teste manual no navegador (proprietário, 12/12/2026):** login com o usuário sintético A, importação de `docs/samples/poc-import-exemplo.json` e exportação; o arquivo exportado (23 registros, formato `poc-import-0.1`) traz os 3 registros do exemplo e o histórico de A. |
| POC-13 | DONE | **Feito (12/12/2026):** inventário e matriz de direitos das seis fontes em [docs/poc-matriz-direitos.md](poc-matriz-direitos.md): edição, páginas, URL oficial, cláusula de uso e decisão para repo público, pacote e metodologia. Resultado: nenhuma fonte é redistribuível inteira; CECR permite extratos de até 500 palavras sem fim comercial com « © Conseil de l'Europe, 2021 »; a página do IRCC permite reprodução não comercial com condições; da FEI, só link e paráfrase. O exemplo de prova de EE proíbe fotocopiar **ou conservar**: a cópia feita em `private/references/` foi apagada. Base privada (5 PDFs + prompt original) em `private/references/` com `SHA256SUMS`. Tabela IRCC TCF Canada → NCLC (EE) conferida e igual à ARCHITECTURE §6.2. Limites técnicos de Skill documentados no POC-02/POC-09 (ZIP ≤ 100 MB, 5.000 entradas; limite por Skill informado só no erro); o pacote de teste tem 4,5 KiB. **Leitura de referência após instalação:** confirmada no app desktop (código `REF-TCF-7Q4X` nas respostas, POC-09). **Política de referências aceita pelo proprietário em 16/12/2026** (ADR-13). **Fora do G0:** o pacote revisado `tcf-ee-corrector-1.0.0-review.zip` segue não localizado (necessário no COR-01, não no G0). |
| POC-14 | DONE | **Custo:** US$ 0 — Supabase Free (plano confirmado pelo proprietário; o token da Management API tem escopo restrito ao projeto e não lê a organização), Vercel Hobby, subdomínios gratuitos (`*.supabase.co`, `*.vercel.app`), sem domínio próprio. **Uso medido em 12/12/2026:** banco 12 MB de 500 MB (quase tudo estrutura do Supabase; `poc_assessments` 56 kB com 11 linhas), 2 usuários, 16 clientes OAuth de teste, 202 requisições de API no dia, bundle da função 2,5 MB. **Login:** Google (gratuito, cliente do proprietário); e-mail embutido inviável (2/h, só para o time). **Região:** `ca-central-1`. **Backup:** `scripts/poc/backup.sh` (roles, schema e dados com `auth.users`, AES-256-GCM, `SHA256SUMS`, contagens de referência) em 17 s. **Restore:** `scripts/poc/restore-test.sh` num banco local isolado em 50 s: contagens e assinaturas idênticas, RLS e hook funcionando; schema igual salvo privilégios padrão (N-21). Runbook: [docs/runbooks/poc-backup-restore.md](runbooks/poc-backup-restore.md). |
| POC-15 | DONE | Relatório consolidado (este documento): 12 testes T0 aprovados, evidência no commit `f226867` e nos relatos do proprietário de 16/12/2026, recomendação GO e **aceite do proprietário registrado em 16/12/2026**. |

## Matriz T0

| Teste | PASS/FAIL/BLOCKED | Evidência | Limitação / ação |
|---|---|---|---|
| T0-01 | PASS | Inspector CLI 2.19.0 lista e executa as ferramentas; `poc:mcp-smoke` 13/13; descoberta e erros conferidos com curl (12/12/2026) | Inspector web com OAuth interativo junto com o T0-02 |
| T0-02 | PASS | Fluxo real no ChatGPT (relato do proprietário, 16/12/2026, seções 1–3 do [guia](runbooks/poc-teste-chatgpt.md)); `poc:oauth-flow` 18/18; `poc:token-expiry` 6/6 (expirado recusado, refresh aceito); MCP recusa sem token, com token inválido, forjado e com sessão sem a audiência do MCP | Renovação pelo ChatGPT ao longo de horas não observada (token de 1 h; refresh testado por script). Escopos limitados aos do Supabase (C-7). Login Google pendente, sem bloquear |
| T0-03 | PASS | A grava Tâche 2 com 13/20 numa conversa e o mesmo registro aparece numa conversa nova; conferido no portal (relato do proprietário, 16/12/2026, seções 1–3 do [guia](runbooks/poc-teste-chatgpt.md)) | — |
| T0-04 | PASS | `poc:isolation` 23/23 e `poc:mcp-smoke` 13/13: nenhum dado de A por MCP, RPC ou REST; escrita, alteração e exclusão negadas; token forjado recusado; pgTAP de RLS (12/12/2026) | Risco residual N-20 (alcance do token OAuth) |
| T0-05 | PASS | `poc:isolation`: concorrência (6 via MCP, 10 via RPC), corrida com payloads diferentes, resposta perdida e requisição abortada → sempre 1 linha, mesmo id ou conflito (12/12/2026) | Recibo é a própria retentativa idempotente; `get_operation_receipt` fica para o BE-06 |
| T0-06 | PASS | Widget renderizado no ChatGPT Web em conversa nova, "Atualizar" funcionando (relato do proprietário, 16/12/2026, seções 1–3 do [guia](runbooks/poc-teste-chatgpt.md)); recurso e metadados validados por `poc:mcp-smoke` e Inspector `--app-info`; sem segredo no widget | — |
| T0-07 | PASS | Pacote `tcf-poc-test` 0.2.0 (27/27) instalado pelo app desktop (modo Chat); Skill ativada de forma implícita e por menção, referência lida (`REF-TCF-7Q4X`), ferramentas MCP usadas junto com a Skill, casos-limite e negativo corretos (relato do proprietário, 16/12/2026, seções 4–5 do [guia](runbooks/poc-teste-chatgpt.md)) | Caminho documentado para conta pessoal exige o app desktop e o marketplace local; upload de ZIP pela web não está documentado |
| T0-08 | PASS | Conta pessoal independente de um amigo conectou o mesmo servidor, autenticou como usuário sintético B, gravou e leu sem ver dados de A; sem compartilhar token nem workspace (relato do proprietário, 16/12/2026, seções 4–5 do [guia](runbooks/poc-teste-chatgpt.md)) | Conta B no plano **Free**: funcionou, apesar de a documentação não prever extensões de plugin no Free; o comportamento pode mudar |
| T0-09 | PASS | Sem falso "salvo" em nenhum caso; falha antes do commit e resposta perdida tratadas com JSON recuperável e retentativa idempotente (`poc:faults` 8/8 e rodada no ChatGPT, relato do proprietário, 16/12/2026, seções 1–3 do [guia](runbooks/poc-teste-chatgpt.md)); comportamento aceito pelo proprietário | O ChatGPT **não pede confirmação** de escrita (C4 não se aplica). Confirmação de ferramentas destrutivas (exclusão, BE-08) não testada |
| T0-10 | PASS | Fluxo textual sem widget: `get_test_assessments` devolve texto além do widget (`poc:mcp-smoke`); importação manual validada: `poc:portal` 13/13 e teste manual no navegador com exportação conferida (12/12/2026) | Fluxo textual no próprio ChatGPT é observado no POC-07 |
| T0-11 | PASS | Matriz de direitos (`docs/poc-matriz-direitos.md`) e política aceita pelo proprietário em 16/12/2026 (ADR-13); referência sintética lida após a instalação (`REF-TCF-7Q4X`, POC-09) | Pacote revisado do Corrector a localizar antes do COR-01 |
| T0-12 | PASS | Nenhum recurso pago habilitado; uso medido muito abaixo das cotas; backup criptografado e restauração testados; restrições documentadas (POC-02 §2.3, POC-14, runbook) | Agendamento automático, destino externo e restore em projeto hospedado ficam para o BE-09 |

## POC-02 — Pesquisa documental (12/12/2026)

Fontes oficiais consultadas em 12/12/2026: developers.openai.com e help.openai.com, supabase.com (docs, pricing, changelog), modelcontextprotocol.io, repositórios `github.com/modelcontextprotocol`, npm e developers.cloudflare.com. Versões de pacotes conferidas no npm no mesmo dia. **Documentação não prova o que uma conta específica consegue fazer**: "não documentado" significa que só o teste real decide.

### 2.1 ChatGPT — matriz de acesso prevista

| Capacidade | Free / Go | Plus | Pro | Business | Enterprise / Edu |
|---|---|---|---|---|---|
| Conectar servidor MCP customizado (web) | Não | Não documentado | Não documentado | Sim; só admins/owners criam o plugin | Sim; permissão "Create plugins with MCPs" desligada por padrão no Enterprise |
| Skills | Não | Não documentado | Não documentado | Sim | Sim |
| Importar plugin por ZIP ("Add ZIP file") | Não | Plano exigido não documentado | Plano exigido não documentado | Idem | Idem |
| Compartilhar plugin por link | Não | Não | Não | Só dentro do workspace | Só dentro do workspace |

Fontes: help.openai.com, artigos 12584461 (servidores MCP customizados), 20001256 (plugins), 20001066 (skills), 20001497 (troubleshooting) e 20001547 (Sites). MCP customizado é "web only".

- **Segunda conta (T0-08):** o caminho mais próximo é o amigo receber o ZIP do plugin e importá-lo ("Add ZIP file"). A cópia não recebe atualizações, "recipients still need access to any included apps and must complete required app authorization", e nem o plano exigido nem o comportamento do MCP incluído estão documentados.
- **Plus/Pro:** só há relatos não oficiais (fórum da comunidade) de um modo desenvolvedor que permitiria MCP customizado. Não vale como evidência.

### 2.2 ChatGPT — requisitos técnicos

- **Pacote:** `plugin.json` com `$schema` `https://agent-plugins.org/schemas/1.0.0/plugin.schema.json`; `mcp.json` com `type: "streamable-http"`, URL HTTPS e auth em `extensions["com.openai"].auth` (`client.mode`: `provided`, `dcr` ou `cimd`). `displayName` ≤ 30 caracteres. O limite de `description` diverge entre páginas (1.024 e 4.000): usar ≤ 1.024. ZIP ≤ 100 MB e 5.000 entradas. Um servidor MCP por plugin. Não é possível adicionar MCP a um plugin que já foi criado só com skills: o pacote precisa nascer com os dois.
- **OAuth:**
  - O servidor de autorização precisa anunciar PKCE `S256`; sem isso o servidor MCP é recusado.
  - Protected resource metadata (RFC 9728) e 401 com `WWW-Authenticate: Bearer resource_metadata="…"`. Para a tela de vinculação aparecer: `securitySchemes` na tool e erro com `_meta["mcp/www_authenticate"]`.
  - Registro do cliente: CIMD (preferido), DCR ou credencial estática.
  - Redirect: `https://chatgpt.com/connector/oauth/{callback_id}`; copiar o valor exato da página de gestão do servidor.
  - O ChatGPT envia `resource=…` nas requisições de autorização e de token e espera esse valor no `aud`.
  - Sem `offline_access`, o acesso pode cair quando o token expira.
- **Confirmações:** tool sem `readOnlyHint` é tratada como escrita e pede confirmação. A escolha vale por tool e por conversa; conversa nova pergunta de novo. Plugins instalados têm níveis de permissão (Always ask, Allow read-only, Allow low-risk, Allow all); "Always allow" só para conta pessoal.
- **UI (MCP Apps):** `text/html;profile=mcp-app`, `_meta.ui.resourceUri`, `_meta.ui.csp`, `_meta.ui.domain` (exigido na submissão). O widget roda em `https://mcp-endpoint-<hash>.web-sandbox.oaiusercontent.com`: a Edge Function precisa liberar CORS para essa origem. `setWidgetState` não é fonte de verdade.

### 2.3 Supabase — plano Free

| Item | Valor documentado |
|---|---|
| Banco | 500 MB |
| Egress | 5 GB + 5 GB em cache |
| Edge Functions | 500.000 invocações/mês; até 100 funções; 256 MB de memória; 150 s de wall clock; 2 s de CPU; bundle de 20 MB (CLI) |
| Auth | 50.000 MAU; provedores sociais incluídos; e-mail embutido: 2 por hora e só para endereços do time (inviável para usuários); SMTP próprio incluído |
| Storage | 1 GB |
| Projetos | 2 ativos por conta, somando todas as organizações em que se é owner/admin; pausados não contam |
| Pausa | Após 7 dias de baixa atividade; retomada manual pelo dashboard em até 1 ano, com dados preservados |
| Cota excedida | Restrição (HTTP 402, banco somente leitura, pausa), sem cobrança no Free |
| Backup | Nenhum automático, sem PITR. Usar `supabase db dump --remote` (roles, schema, dados). Dump de dados inclui `auth.users` (verificado com `--dry-run` na CLI 3.6.0); configurações de Auth e chaves não entram |
| Logs | 1 dia |
| Região | `ca-central-1` (Canada Central) disponível; não pode ser trocada depois |

- **Servidor OAuth 2.1:** beta, disponível em todos os planos, sem custo. Grants `authorization_code` e `refresh_token`; PKCE `S256`; DCR (`allow_dynamic_registration`). CIMD e o parâmetro `resource` (RFC 8707) não estão documentados. `aud` fixo `"authenticated"` (alterável por Custom Access Token Hook). Sem escopos customizados: só `openid`, `email`, `profile` e `phone`. A tela de consentimento é nossa (Site URL + authorization path). Exige chaves de assinatura assimétricas (ES256/RS256).
- **MCP em Edge Function (guia oficial):** `npm:@modelcontextprotocol/server@^2.0.0`, `npm:@supabase/server@1` (`withSupabase`, `withOAuthProtectedResource`, a partir de 1.6.0) e `npm:@supabase/middleware@1` (`pipeline`). `verify_jwt = false`, senão o gateway barra a descoberta. A metadata RFC 9728 fica em `<url-da-função>/oauth-protected-resource`, não em `/.well-known`.
- **HTML:** Edge Functions só servem HTML com domínio customizado, que não está no Free. A tela de consentimento precisa de hospedagem externa gratuita.
- **Runtime:** o Edge Runtime é "Deno 2.1 compatible" (o repositório do edge-runtime usa Deno 2.1.4), e o `functions serve` local não usa o Deno da CLI.
- **Código fora de `supabase/functions/`:** só aparece num changelog de 2025, para deploy via API (`--use-api`); o comportamento no `serve` local não está documentado.
- **Dev local:** `config.jsonc` é o formato atual da CLI. `supabase test db` (pgTAP) exige `supabase start`, que usa Docker.
- **Data API:** projetos hospedados deixaram de expor tabelas novas automaticamente (novos projetos desde 30/05/2026, todos desde 30/10/2026). O `config.jsonc` local continua caindo para `true`: divergência (N-07).

### 2.4 MCP, SDK e Cloudflare

- **Especificação MCP atual: 2026-07-28.** Protocolo sem estado (sem sessões, sem `initialize`), `server/discover` obrigatório, cabeçalhos `MCP-Protocol-Version`, `Mcp-Method` e `Mcp-Name`, validação de `Origin` obrigatória. Autorização: protected resource metadata obrigatória, `resource` (RFC 8707) obrigatório, e o servidor **deve** validar que o token foi emitido para ele. CIMD recomendado; DCR depreciado, mas aceito.
- **SDK escolhido para a PoC:** `@modelcontextprotocol/server` 2.5.0. Tem `createMcpHandler` (Web-standard, sem estado, atende clientes da era 2025 por padrão) e helpers de auth sem Express (`requireBearerAuth` com `expectedResource`, `oauthMetadataResponse`). É o que o guia da Supabase usa.
- **Widget:** `@modelcontextprotocol/ext-apps` 2.0.4 com `@modelcontextprotocol/client` e `core` 2.5.0. O ext-apps 2.x exige o SDK v2 e é incompatível com `@modelcontextprotocol/sdk` 1.x.
- **Supabase:** `@supabase/server` 1.10.0. Zod 4.6.7 é compatível com tudo.
- **Descartados:** `@modelcontextprotocol/sdk` 1.x (linha de manutenção, correções garantidas até cerca de 27/01/2027) e `mcp-lite` 0.10.0 (sem release há um ano e só protocolos de 2025).
- **MCP Inspector 2.19.0:** Streamable HTTP e OAuth (DCR ou client id fixo; callback `http://localhost:6274/oauth/callback`). Exige Node `^24.22.1`: **o Node fixado (24.16.0) não atende** (N-02).
- **Cloudflare Pages Free:** 500 builds/mês, 1 build por vez, 20.000 arquivos, 25 MiB por arquivo; assets estáticos grátis e ilimitados; Functions dividem a cota de 100.000 requisições/dia do Workers.
- **Cloudflare Workers:** a Cloudflare recomenda Workers para projetos novos, sem depreciar o Pages. Workers com assets estáticos só aceita domínio customizado com nameservers na Cloudflare.

### 2.5 Conflitos com a arquitetura

| # | Conflito | Impacto | Encaminhamento |
|---|---|---|---|
| C-1 | A spec MCP exige validar a audiência do token e o ChatGPT envia `resource`, mas o Supabase emite `aud: "authenticated"` fixo e não documenta RFC 8707. **Confirmado em 12/12/2026:** o `resource` enviado não aparece no token | T0-02; segurança | **Resolvido (12/12/2026):** `custom_access_token_hook` acrescenta `<projeto>/functions/v1/mcp` ao `aud` dos tokens com `client_id` (derivado do `iss`, sem URL fixa no código), e o servidor MCP exige essa audiência e o emissor. Sessão comum do portal é recusada pelo MCP. Limite conhecido: todo cliente OAuth recebe a audiência do MCP, pois há um único servidor de recursos; rever se surgir outro |
| C-2 | O ChatGPT prefere CIMD; o Supabase só documenta DCR | DCR aberto permite que qualquer um registre clientes | Aceitável na PoC; reavaliar antes do beta |
| C-3 | A tela de consentimento OAuth não pode ser servida pela Edge Function no Free | POC-04 precisa de hospedagem estática gratuita desde já | Resolvido: tela publicada na Vercel (`apps/poc-web`, ADR-12) |
| C-4 | MCP customizado e Skills só documentados para planos de empresa. **Resolvido na prática (16/12/2026):** conta A (Plus) usou MCP customizado e Skill (app desktop); conta B independente usou o serviço | T0-07/T0-08 críticos — aprovados | Proprietário informa os planos de A e B; teste real no POC-07 antes de investir no resto. Se falhar, alternativas da ARCHITECTURE §3.3 (workspace, portal manual) exigem decisão do proprietário |
| C-5 | Confirmação de escrita a cada conversa nova com MCP customizado | "Salvar automaticamente" tenderia a virar "salvar com uma confirmação" | **Resolvido (16/12/2026):** no Plus, com MCP customizado, o ChatGPT grava sem pedir confirmação; o proprietário aceitou. O consentimento de armazenamento passa a ser responsabilidade do serviço (N-24). Comportamento do host pode mudar: manter o registro recuperável e a idempotência |
| C-6 | Deno local 2.9.9 contra Edge Runtime compatível com Deno 2.1 | `deno check` local pode aceitar APIs que não existem em produção | Validar com `supabase functions serve` e deploy de teste; considerar fixar o Deno local na linha 2.1 |
| C-7 | O Supabase não tem escopos customizados | O teste "token sem escopo" do T0-02 fica limitado a `openid`, `email`, `profile`, `phone` | Ajustar o teste; a autorização fica no principal + RLS |
| C-8 | ADR-04 cita Cloudflare Pages; a Cloudflare recomenda Workers | Escolha de hospedagem do portal e do consentimento | Resolvido pelo ADR-12: Vercel Hobby na PoC; portal do produto decidido no TRK-08 |

## Pendências do proprietário

Nenhuma bloqueia o E1.

1. **Testador Google** (POC-04): `POC_TESTER_EMAILS` no `.env.local` e o mesmo e-mail como usuário de teste no Google Cloud.
2. **Exemplo de prova de EE da FEI:** o documento proíbe conservá-lo; ainda há uma cópia no Downloads do proprietário (decisão dele).
3. **Nome do produto:** a marca TCF® é registrada; decidir antes de qualquer publicação.
4. **Pacote revisado do Corrector** (`tcf-ee-corrector-1.0.0-review.zip`): localizar antes do COR-01.

Resolvidas: decisão G0 = GO, política de referências e riscos residuais aceitos, plano da conta B (Free) e modo do app (Chat) informados em 16/12/2026; testes no ChatGPT das seções 1–5 do guia concluídos em 16/12/2026 (POC-04, 07, 08, 09, 10, 11); falhas simuladas desligadas. Em 12/12/2026: Node 24.24.0 instalado pelo proprietário e fixado (N-02); Docker escolhido para o ambiente local (N-06); login por Google; organização Supabase no plano Free e projeto novo `tcf-poc` em `ca-central-1`; conta A (Plus) com opção de MCP customizado (N-13); publicação do prompt original autorizada; token da Management API e cliente OAuth do Google criados pelo proprietário.

## Notas e divergências encontradas

Candidatas a ADR ou a ajuste nos documentos. Nenhuma muda requisito; todas aguardam ciência do proprietário.

- **N-01 — Supabase CLI 3.x usa `supabase/config.jsonc`**, não `config.toml` como na árvore da ARCHITECTURE §4 (desde a CLI 3.4.0; o TOML continua aceito). Ajustar o documento na próxima revisão.
- **N-02 — Versão do Node.** O Node 24 está em manutenção até abril/2028 e basta para as ferramentas (as Edge Functions rodam em Deno). Mas o MCP Inspector 2.19.0 exige Node ≥ 24.22.1, e o fixado é 24.16.0. Resolvido em 12/12/2026: Node 24.24.0 instalado pelo proprietário via nvm e fixado em `.nvmrc` (substitui `.node-version`; o CI lê o mesmo arquivo); `engines` exige ≥ 24.22.1. Reavaliar o Node 26 (LTS ativo) no BE-01.
- **N-03 — Deno fixado via npm** (`"deno-cli": "npm:deno@2.9.9"`), não instalado globalmente. Ao adicionar `deno` direto, o pnpm 12 o converte em `devEngines.runtime`, o que declara Deno como runtime do projeto inteiro e faz todo comando `npm` falhar no repositório. O alias evita isso. O postinstall do pacote fica bloqueado (`allowBuilds: deno: false`): ele só copia o binário já baixado, e o `bin.cjs` faz o mesmo na primeira execução. O Edge Runtime é compatível com Deno 2.1, não 2.9 (C-6).
- **N-04 — Idade mínima de publicação do pnpm respeitada.** O Biome 2.6.11 saiu no dia (12/12/2026, ~14h34 UTC) e foi barrado; fixado 2.6.10. Regra registrada no `AGENTS.md`: não criar exceções.
- **N-05 — Ambiente local do mantenedor.** O Homebrew instalado é a versão Intel (x86_64, Rosetta) num Mac Apple Silicon, sem suporte no macOS 27: não há binários prontos e `deno`/`gh` exigiriam compilar do zero. Por isso as ferramentas foram fixadas via npm no projeto. O `gh` não foi instalado (opcional).
- **N-06 — Stack local experimental do Supabase.** `SUPABASE_EXPERIMENTAL_STACK_ENABLED=1 supabase init --force` (a doc ainda mostra o nome antigo `SUPABASE_EXPERIMENTAL_STACK`, que continua aceito com aviso). Roda nativo, sem Docker, no Apple Silicon; é experimental e não aceita `edge_runtime.deno_version` customizado nem TLS local. Substitui o `config.jsonc` gerado. Não confirmado se `supabase test db` funciona sem Docker. Decisão em 12/12/2026: usar Docker (caminho estável, com pgTAP); o stack experimental não foi aplicado.
- **N-07 — `api.auto_expose_new_tables`.** O `config.jsonc` local cai para `true` (tabelas novas expostas à Data API sem GRANT), enquanto projetos hospedados já não expõem por padrão desde 2026. Aplicado no POC-03: `"auto_expose_new_tables": false` no `config.jsonc` e GRANTs explícitos na migration, alinhado a "grants mínimos" (ARCHITECTURE §8.1).
- **N-08 — SDK MCP.** Resolvida no POC-02 (§2.4).
- **N-09 — Contratos compartilhados Node/Deno.** Resolvida no POC-05: o deploy com bundling via Docker incluiu `packages/poc-contracts` (fora de `supabase/functions/`) no pacote da função (2,5 MB). `packages/poc-contracts` roda nos dois: `deno check` e execução via `deno eval` a partir do repositório funcionam (payload válido aceito, `user_id` forjado rejeitado). Importar código de fora de `supabase/functions/` só tem respaldo no deploy via API (`--use-api`, changelog de 2025); o `serve` local não está documentado. Testar no POC-05; alternativa: copiar para `supabase/functions/_shared/`.
- **N-10 — Documentos de planejamento restaurados.** Um `biome check --write` rodado no POC-01, antes de o Markdown ser excluído do Biome, reformatou tabelas e um bloco JSON de `PRD.md`, `ARCHITECTURE.md` e `BACKLOG.md`. Os três foram restaurados byte a byte do pacote original `tcf-canada-planning-v1.0.0.zip` (SHA-256 `83313495d1378220123bfa9145b599625c89dbdf314fdce83cdfe9e4b39fc164`). Desde então o Biome ignora `**/*.md`; as únicas mudanças nos documentos são as da revisão 1.1 (N-11).
- **N-11 — Repositório público (ADR-11).** Decisão do proprietário em 12/12/2026 de manter o repositório GitHub público. Revisão 1.1 dos documentos: PRD §2 (decisão) e §10 (licença do código como decisão aberta); ARCHITECTURE ADR-11, §3.1 (evidências redigidas), §4 (o que entra e o que fica fora do Git, controles de CI), §10 (baseline fora do repositório), §11.3 (backup fora dos logs públicos de Actions), §13 (risco de exposição); BACKLOG POC-01, modelo do relatório, COR-01, BET-03, DoD, prompt §14 e decisão aberta de licença em §15. No repositório: seção em `AGENTS.md`, aviso no `README.md`, `*.har` no `.gitignore`.
- **N-24 — Gravação sem confirmação do host.** Como o ChatGPT grava sem perguntar (T0-09), nada do lado do host garante que o usuário quis salvar. O consentimento de armazenamento (FR-06) tem de ser verificado no servidor, dentro da transação (`CONSENT_REQUIRED`, ARCHITECTURE §7.1), e a Skill do Corrector deve pedir o opt-in uma vez e respeitar a recusa. Conteúdo do usuário (enunciado, texto) não pode induzir gravações: tratado como dado, nunca como instrução (ARCHITECTURE §8.2).
- **N-22 — `mcp.json` da OpenAI × schema portátil.** O exemplo oficial da OpenAI põe a autenticação em `mcpServers.<nome>.extensions["com.openai"].auth`, mas o `mcp.schema.json` do Agent Plugins 1.0.0 fecha o objeto do servidor (`additionalProperties: false`, só `type`/`url`/`headers`). O pacote segue o formato da OpenAI, que é quem consome o arquivo; o validador (`poc:plugin-schemas`) registra a falha esperada. O instalador do ChatGPT é a validação que vale (T0-07).
- **N-23 — Deno pode reescrever o `package.json`.** Ao rodar um script com `npm:` sem `deno.json`, o Deno 2.9 encontrou o `pnpm-workspace.yaml` e acrescentou `workspaces` ao `package.json` (revertido). Scripts Deno avulsos rodam com `--no-config` e `DENO_NO_PACKAGE_JSON=1`.
- **N-21 — Privilégios padrão do schema `public` no projeto hospedado.** O teste de restauração comparou o schema do backup com o gerado pelas migrations: no projeto remoto (criado em 12/12/2026), os privilégios padrão dão `ALL` em tabelas, funções e sequências novas do `public` para `anon` e `authenticated`; no local (`auto_expose_new_tables: false`), não há DML, mas sobram `TRUNCATE`, `REFERENCES`, `TRIGGER` e `MAINTAIN`. A mudança de "não expor tabelas novas" anunciada pela Supabase não aparece nos privilégios padrão deste projeto. As migrations da PoC revogam tudo explicitamente, e um teste-guarda (`security_guards.test.sql`, local e remoto) falha se qualquer tabela ou função do `public` der privilégio ao `anon`, se faltar RLS ou se `authenticated` tiver `TRUNCATE`/`UPDATE`/`DELETE`. Avaliar no BE-04 revogar os privilégios padrão na própria migration inicial.
- **N-20 — Alcance do token OAuth.** O access token emitido para um cliente OAuth (o ChatGPT, por exemplo) é um JWT comum de usuário: além do servidor MCP, ele funciona direto na API REST do Supabase com a chave publicável. Só alcança os dados do próprio titular (RLS), mas o alcance é maior que o necessário, e o Supabase não tem escopos customizados (C-7). Avaliar no BE-04: políticas que distingam tokens com `client_id`, ou acesso a dados só por RPC.
- **N-18 — `pnpm dlx` executa scripts de instalação.** Diferente do workspace (`allowBuilds`), o `dlx` rodou o postinstall do MCP Inspector (`scripts/install-clients.mjs`) antes de qualquer revisão. Lido depois: instala dependências dos clientes só num checkout do repositório do Inspector e não faz nada como pacote. Regra: ler o postinstall antes de usar um pacote novo via `dlx`.
- **N-19 — Edge Function: dependências transitivas não travadas.** As versões diretas estão fixadas no `deno.json`, mas sem `deno.lock` as transitivas (ex.: `jose`) seguem os intervalos dos pacotes. Aceitável na PoC; travar no BE-01. A mudança de config de Auth (hook) levou alguns segundos para aparecer no GET da Management API.
- **N-15 — Config de Auth no projeto hospedado.** O `supabase config push` envia tudo o que o `config.jsonc` declara: o diff mostrou que desligaria confirmação de e-mail e MFA e trocaria `site_url` no projeto remoto. Além disso, as opções do servidor OAuth aparecem como "unmanaged" (o push não as aplica). Solução: `scripts/poc/configure-auth.ts` chama `PATCH /v1/projects/{ref}/config/auth` só com os campos da PoC (nomes conferidos na especificação OpenAPI da Management API). Exige token pessoal do proprietário. A API devolve campos secretos mascarados; o script os trata como só de escrita (reenvia se o remoto estiver vazio ou com `--rotate-secrets`).
- **N-16 — Vercel CLI.** Não entra como dependência do projeto: puxa dezenas de pacotes `@vercel/*` publicados há horas (barrados pela idade mínima do pnpm) e um script de instalação do `esbuild`. Roda sob demanda com `pnpm dlx vercel@68.10.0` (fixada). Peculiaridade: com uma CLI global antiga no PATH (35.1.0 nesta máquina), a 68 delega o `deploy` para ela; o `deploy-web.sh` usa um PATH reduzido.
- **N-17 — Armadilhas encontradas.** `supabase projects api-keys` devolve a chave secreta mascarada sem `--reveal`. `process.loadEnvFile` não sobrescreve variáveis já exportadas no shell. Um scan pelo prefixo `sb_secret_` dá falso positivo no bundle (o supabase-js cita o prefixo); o `check-bundle-secrets` compara valores reais.
- **N-14 — Supabase CLI 3: alvo local por padrão.** `db push`, `db query` e `test db` atuam no banco local, a menos que se passe `--remote`; alterações no projeto hospedado exigem `--yes` (ou `SUPABASE_YES` exportado no shell). `--project-ref` está depreciado em favor de `--remote=<ref>`. O ref e a senha do banco ficam em `.env.local` (ignorado pelo Git).
- **N-13 — MCP customizado no plano Plus (12/12/2026).** Verificado pelo proprietário na conta A (Plus, web): em chatgpt.com/plugins → "+" → "Add custom MCP server" abre um formulário com nome, ícone (PNG, até 10 KB), descrição, conexão por "Server URL" ou "Tunnel", autenticação "OAuth", "Advanced OAuth settings" (revisar as configurações descobertas ou informar manualmente, escolher o método de registro do cliente e os escopos padrão), aviso de risco com aceite obrigatório e o botão "Create as a plugin". A documentação oficial só cita Business e Enterprise/Edu (§2.1); a interface do Plus oferece a opção. Ainda não prova que a conexão funciona: isso é o POC-07.
- **N-12 — Configuração do GitHub (12/12/2026).** Feita pelo proprietário na interface web: Settings → Advanced Security → Secret Protection e Push protection ativados; Settings → Actions → General → Workflow permissions somente leitura, "Allow GitHub Actions to create and approve pull requests" desmarcado, "Require approval for all external contributors". Evidência: confirmação do proprietário; não verificado por API (o `gh` não está instalado e o estado dessas opções só é visível para administradores). O uso de e-mail noreply nos commits foi dispensado pelo proprietário e retirado da ARCHITECTURE §4.

## Confirmações do host observadas

Observado no ChatGPT Web, conta Plus, com o servidor conectado por "Add custom MCP server" (relato do proprietário, 16/12/2026, seções 1–3 do [guia](runbooks/poc-teste-chatgpt.md)): **nenhum pedido de confirmação** para `save_test_assessment` (ferramenta com `readOnlyHint: false`), nem na primeira gravação da conversa, nem em conversa nova. A documentação da OpenAI diz que ações de escrita pedem confirmação por padrão; na prática, não pediu. Consequências: C4 (negar a confirmação) não se aplica; o "salvar automaticamente" do PRD é viável; o consentimento passa a ser do serviço (N-24). Não testado: ferramentas com `destructiveHint: true` (exclusão, BE-08) e o comportamento do plugin instalado (POC-09).

## Custos / quota e backup

Nenhum serviço provisionado. Custo atual: US$ 0. Quotas do Supabase Free em §2.3: cota excedida gera restrição, não cobrança. O Free não tem backup automático; a estratégia via `db dump` criptografado foi testada no POC-14 (runbook em `docs/runbooks/poc-backup-restore.md`).

## Matriz de referências e direitos

Ver [docs/poc-matriz-direitos.md](poc-matriz-direitos.md) (POC-13). Política proposta: nada da FEI copiado, metodologia em texto próprio com fontes, extratos curtos do CECR dentro da licença, tabela IRCC com fonte; base privada em `private/references/`.

## Riscos ainda abertos

- ~~**Crítico:** instalação na conta pessoal de um amigo sem caminho documentado (C-4).~~ Mitigado em 16/12/2026: a conta independente de um amigo usou o serviço (T0-08). Resta registrar o plano dela; o caminho com Skill exige o app desktop e não está documentado para planos pessoais, então pode mudar.
- **Médio:** token OAuth também vale na API REST do Supabase, restrito ao próprio titular (N-20).
- **Alto:** servidor OAuth 2.1 do Supabase em beta.
- Exposição pelo repositório público (ADR-11): mitigada por `.gitignore`, secret scanning, push protection, revisão do diff antes do push e evidências redigidas.
- Pausa do projeto Free após 7 dias sem atividade derruba o conector até retomada manual.
- Privilégios padrão do `public` expõem objetos novos no projeto hospedado se uma migration esquecer de revogar (N-21); mitigado por teste-guarda.
- Licença do código não definida (BACKLOG §15).
- Peças revisadas da baseline do Corrector não localizadas (`SKILL.md` revisado e metodologia).
- **Marca TCF®** registrada no INPI pela FEI: o nome "TCF Canada Writing Coach" e a identidade visual precisam de revisão antes de qualquer publicação (PRD §10, REL-01).

## Alternativas / ADRs

**ADRs aceitas pelo proprietário durante o E0:** ADR-11 (repositório público) e ADR-12 (hospedagem web da PoC na Vercel Hobby), registradas na ARCHITECTURE.

**Candidatas, a formalizar no BE-01 com aceite do proprietário:**

| Candidata | Decisão proposta | Origem |
|---|---|---|
| Audiência do token | Hook de token acrescenta a URL do MCP ao `aud` dos tokens com `client_id`; o MCP exige essa audiência e o emissor | C-1 (resolvido na PoC) |
| SDK MCP | `@modelcontextprotocol/server` v2 + `@supabase/server` na Edge Function; `ext-apps` 2.x no widget | POC-02 §2.4, POC-05 |
| Política de referências | Link + paráfrase; extratos do CECR dentro da licença; tabela IRCC com fonte; nenhum PDF distribuído | POC-13 |
| Origem do registro | Derivada do token no banco (`mcp` × `manual_import`), nunca informada pelo cliente | POC-12 |
| Formato do `mcp.json` | Formato da OpenAI (auth em `extensions["com.openai"]`), mesmo falhando no schema portátil | N-22 |
| Privilégios padrão | Migration inicial revoga privilégios padrão do `public` para `anon`/`authenticated`, além do teste-guarda | N-21 |
| Alcance do token OAuth | Restringir o uso do token de cliente OAuth fora do MCP (políticas por `client_id` ou só RPC) | N-20 |

**Alternativas prontas se os testes no ChatGPT falharem** (ARCHITECTURE §3.3): conexão individual por usuário pelo "Add custom MCP server" (já disponível no Plus); ferramentas textuais + portal se o widget falhar (o fallback textual e o portal estão prontos); instruções nas descrições das ferramentas se a Skill não carregar; portal manual se a integração não for viável para amigos.

## Como reproduzir a evidência

Pré-requisitos: `.env.local` preenchido (ver `.env.example`), Docker em execução para o banco local, Node 24.24.0.

```sh
corepack pnpm check && corepack pnpm test:db
corepack pnpm exec supabase test db --remote --yes
corepack pnpm poc:oauth-flow && corepack pnpm poc:token-expiry
corepack pnpm poc:mcp-smoke && corepack pnpm poc:isolation
corepack pnpm poc:faults        # exige POC_FAULT_INJECTION=on na função
corepack pnpm poc:portal && corepack pnpm poc:plugin-build
```

## Aceite explícito do proprietário

- **Decisão:** **GO**
- **Data:** 16/12/2026
- **Registro:** resposta do proprietário na sessão de trabalho: "1. Free · 2. Chat · 3. aceito · 4. go", dada após a apresentação da recomendação e da lista de riscos residuais.
- **Política de referências (`docs/poc-matriz-direitos.md`):** aceita sem ajustes (ADR-13).
- **Riscos residuais aceitos:** servidor OAuth do Supabase em beta; ChatGPT grava sem confirmação e esse comportamento pode mudar (N-24); caminho com Skill para contas pessoais depende do app desktop e não está documentado; uso no plano Free não documentado pela OpenAI; token OAuth também vale na API REST, restrito ao titular (N-20); privilégios padrão do `public` mitigados por teste-guarda (N-21); pausa do projeto Free após 7 dias sem uso; marca TCF® no nome do produto.
- **Requisitos alterados:** nenhum.
- **Consequência:** E1 (fundação, BE-01 a BE-11) liberado. E2–E7 seguem bloqueados até o G1. Publicação, produção com dados reais e serviços pagos continuam exigindo aprovação específica.
