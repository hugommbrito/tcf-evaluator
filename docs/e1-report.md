# Relatório do E1 — Fundação de backend, dados e privacidade

> Documento vivo, no estilo do [relatório da PoC](poc-report.md). `DONE` só com evidência de teste; dependência humana = `BLOCKED`, com a ação esperada e de quem.
> **Documento público (ADR-11):** contas por pseudônimo; sem e-mails, nomes, project ref, URL do endpoint, IDs reais ou capturas com dados pessoais.
> **Gate:** G0 = GO em 16/12/2026. **G1 condicional aprovado pelo proprietário em 16/12/2026** (ver "Decisões do proprietário no E1"): E2 e E3 liberados nos limites definidos por ele; E4–E7 continuam proibidos. O andamento do E2 e do E3 está em [docs/e2e3-report.md](e2e3-report.md).

## Resumo (16/12/2026)

- **BE-01 a BE-11 executados no stack local**, um commit por item, cada um com CI verde (exceção registrada: E-09 e E-10, corrigidas no push seguinte).
- **O que existe agora:** contratos versionados com fixtures; 14 tabelas em `app` com integridade por titular e imutabilidade; RLS e privilégios mínimos com guardas; funções do schema `api` para perfil, consentimento, gravação idempotente, histórico, exclusão e exportação; hook de audiência; servidor MCP com 10 ferramentas; tela de consentimento OAuth com onboarding e página da conta; backup criptografado com restore testado; correlação, limites, pausa por cota e verificação de saúde.
- **Evidência local e no CI:** 212 testes pgTAP, 73 testes de integração (OAuth real, MCP, Data API, concorrência, resposta perdida, isolamento A/B, exclusão, desconexão, correlação), 96 testes unitários, ciclo de backup e restauração a cada push.
- **Nada remoto foi alterado no E1.** O projeto de teste ainda tem os objetos da PoC; a transição está pronta ([runbook](runbooks/transicao-ambiente-de-teste.md)) e espera autorização.
- **G1 condicional (16/12/2026):** o proprietário aceitou a fundação com base nos testes locais e no CI e liberou o E2 e o E3. Ficam como **condições antes do beta e de qualquer dado real**: transição do projeto de teste e teste real no ChatGPT; aprovação da política de privacidade e retenção, da estratégia de exclusão e da revisão de ameaças; backup externo agendado. Ver "Checklist do G1" e "Decisões do proprietário no E1".

## Andamento por item

| ID | Status | Evidência / pendência |
|---|---|---|
| BE-01 | DONE | Ver [BE-01](#be-01--monorepo-pacotes-migrations-e-ci-16122026). Local: `pnpm install --frozen-lockfile` sem `node_modules`, `pnpm check` (lint, tipos, 31 testes, `deno check`, varredura de segredos), `db reset` + pgTAP 15/15, prova negativa do teste-guarda, tipos do banco em dia. CI #23 verde no commit `507a051` (jobs `check` e `db`, incluindo varredura de segredos e tipos em dia) |
| BE-02 | DONE | Ver [BE-02](#be-02--contratos-versionados-16122026). Contratos de avaliação, prova completa, erros, perfil, consentimentos, recibos e consultas; 8 fixtures válidos e 17 inválidos; 72 testes unitários; `deno check` ok. CI #24 verde (`4c86db5`) |
| BE-03 | DONE | Ver [BE-03](#be-03--tabelas-do-domínio-16122026). 11 tabelas em `app`, FKs compostas por titular, imutabilidade, transições de sessão; `db reset` local e pgTAP 53/53 (38 de estrutura). CI #25 verde (`e1e1974`). Aplicação no projeto de teste: na transição, com autorização |
| BE-04 | DONE | Ver [BE-04](#be-04--rls-privilégios-e-regras-do-token-16122026). Políticas por titular em todas as tabelas, privilégios mínimos, origem e canal derivados do token, concessão de consentimento só por sessão própria; pgTAP 86/86 (33 de RLS); integração pela Data API 9/9 (schemas fora, GraphQL fora, tokens forjados recusados). CI #26 verde (`12d18d8`). As funções do schema `api` entram com cada operação (BE-05 a BE-08), cada uma com seu teste A/B |
| BE-05 | IN PROGRESS | Ver [BE-05](#be-05--oauth-perfil-onboarding-e-consentimentos-16122026). **Local: feito e testado** (hook ADR-14, funções de perfil e consentimento, função MCP, `apps/web` com consentimento, onboarding e conta; pgTAP 116/116, integração 30/30; CI #27 verde em `2311836`, com OAuth e MCP rodando no CI). **Remoto: transição e publicação feitas em 16/12/2026** (bloco A do [relatório do E2/E3](e2e3-report.md#bloco-a--transição-e-publicação-no-projeto-de-teste-16122026): pgTAP 212/212 e fumaça OAuth + MCP 19/19 no projeto de teste). **BLOCKED (proprietário):** teste real no ChatGPT e login Google real |
| BE-06 | DONE | Ver [BE-06](#be-06--gravação-transacional-e-idempotente-16122026). `save_assessment`, `save_exam_assessment` e `get_operation_receipt` (banco e MCP); consentimento na transação; corrida e resposta perdida sem duplicar; pgTAP 147/147 (31 de gravação); integração 48/48 (18 de gravação). `begin_production` não implementado (decisão registrada). CI #28 verde (`fadb81f`) |
| BE-07 | DONE | Ver [BE-07](#be-07--leitura-do-histórico-16122026). Perfil e metas (BE-05); `list_assessments` por cursor estável, sem textos, filtros validados, página ≤ 50; `get_assessment` devolve exatamente o que foi salvo; pgTAP 165/165 (18 de histórico); integração 57/57 (9 de histórico) |
| BE-08 | DONE | Ver [BE-08](#be-08--exclusão-desconexão-e-exportação-16122026). Exclusão de avaliação e produção (MCP e banco) com resultado global dependente e recibo removidos; conta só pela sessão própria; exportação; desconexão OAuth; log de exclusões com reaplicação após restore; runbook. pgTAP 194/194 (28 de exclusão); integração 68/68 (11 de exclusão). CI #31 verde (`2ce8982`) |
| BE-09 | IN PROGRESS | Ver [BE-09](#be-09--backup-e-restauração-16122026). **Local: feito e testado** — backup criptografado com retenção, restore com Auth, contagens idênticas e pgTAP 194/194 no restaurado, ciclo completo no CI. **BLOCKED (proprietário):** executor agendado, destino externo e guarda da senha; backup e restore do projeto hospedado depois da transição; RPO/RTO com volume real. CI #32 falhou no passo de backup (ver E-10); corrigido no commit do BE-10 |
| BE-10 | DONE (local) | Ver [BE-10](#be-10--observabilidade-limites-e-alertas-16122026). Correlação por requisição no cabeçalho, nos erros e em logs sem conteúdo (auditado); limite de taxa, pausa de gravações por cota, retrato de saúde, limpeza de clientes OAuth, verificação de saúde e linha de base de latência; runbook. pgTAP 210/210 (16 de operação); integração 73/73 (5 de correlação). O agendamento dos alertas segue a decisão do BE-09. CI #33 verde (`8cf948b`), inclusive o ciclo de backup |
| BE-11 | DONE (G1 condicional) | Ver [BE-11](#be-11--revisão-de-ameaças-e-preparação-do-g1-16122026). Revisão de ameaças, guardas novas (definer e troca de papel), política de privacidade e retenção propostas, transição preparada. **G1 condicional assinado pelo proprietário em 16/12/2026.** Condições antes do beta e de dados reais: transição e teste real no ChatGPT; aprovação da política, da retenção, da estratégia de exclusão e da revisão de ameaças; backup externo agendado |

## BE-01 — Monorepo, pacotes, migrations e CI (16/12/2026)

**Feito:**

- **PoC fora da árvore:** `apps/poc-web`, `apps/poc-widget`, `packages/poc-contracts`, `plugins/tcf-poc-test`, `scripts/poc`, a função `mcp`, as três migrations `poc_*` e seus testes pgTAP. Tudo preservado na tag anotada `poc-g0` (commit `6148cec`, último da PoC). Runbooks, relatório e JSON de exemplo ficam em `docs/` com nota apontando para a tag.
- **`packages/schemas` (`@tcf/schemas`):** primitivas transversais já provadas na PoC: `SCHEMA_VERSION`, `RequestId`, os 12 códigos de erro da ARCHITECTURE §7, `ToolError` estrito, `OperationStatus` e `isConfirmedSave` (só `saved`/`already_saved` confirmam). 18 testes. Conferido também pelo Deno (`check:deno`).
- **`packages/types` (`@tcf/types`):** tipos do schema `api` gerados pela CLI (`pnpm gen:types`); o job `db` do CI regenera e falha se o arquivo versionado estiver desatualizado.
- **Migration de fundação** (`supabase/migrations/…_foundation.sql`): schemas `app` e `api` (ADR-19), `USAGE` só para `authenticated`, nada para `anon`; privilégios padrão do papel `postgres` revogados para `PUBLIC`, `anon` e `authenticated`, globalmente e no `public` (ADR-18).
- **Data API local expõe só `api`** (`supabase/config.jsonc`), o que também tira o GraphQL.
- **Teste-guarda ampliado** (`security_guards.test.sql`, 15 testes): schemas e `USAGE`; `api` só com funções; `public` sem tabelas; nenhum privilégio de `PUBLIC`/`anon` em relações e funções (lendo `acldefault` quando a ACL é nula, porque ACL nula de função significa `EXECUTE` para `PUBLIC`); `authenticated` sem `TRUNCATE`/`REFERENCES`/`TRIGGER`/`MAINTAIN`; RLS em toda tabela; `search_path` fixo em toda função de `app` e `api`; objetos de prova criados na transação nascem sem privilégio para `PUBLIC`, `anon` e `authenticated`.
- **Verificador de segredos** (`scripts/security/`): `pnpm check:secrets` compara as linhas acrescentadas no diff staged com os valores do `.env.local` (exceto os e-mails sintéticos) e com padrões de credenciais (JWT, chaves e token do Supabase, URL de projeto, segredo e chave do Google, token do GitHub, chave privada); `check:secrets:tracked` varre todos os arquivos versionados e roda no `pnpm check` e no CI. Nunca imprime valores. 11 testes (credenciais falsas montadas em tempo de execução, para o código-fonte não disparar o push protection do GitHub).
- **`scripts/lib/env.ts`:** leitura do `.env.local` sem sobrescrever variáveis exportadas e sem imprimir valores. 2 testes.
- **CI:** sai a conferência do widget da PoC; entram a varredura de segredos (job `check`) e os tipos do banco em dia (job `db`). Actions continuam fixadas por SHA, permissões só de leitura, sem segredos.
- **`.gitignore`:** `*.zip` e `*.pdf` em qualquer lugar (baseline e PDFs oficiais não entram nem fora de `private/`).
- **Documentação:** ARCHITECTURE 1.4 (ADR-14 a 19 e correções), PRD 1.3, BACKLOG 1.3, `AGENTS.md`, `README.md`, `.env.example` sem as variáveis da PoC.
- **Sem dependências novas:** o lockfile só perdeu pacotes da PoC (`zod` 4.6.7 já estava nele); nenhuma versão nova entrou.

**Evidência (16/12/2026, máquina do mantenedor, Node 24.24.0):**

| Verificação | Comando | Resultado |
|---|---|---|
| Instalação reprodutível | `rm -rf node_modules packages/*/node_modules && corepack pnpm install --frozen-lockfile` | ok, lockfile em dia |
| Lint, tipos, testes, Deno, segredos | `corepack pnpm check` | Biome limpo; `tsc` na raiz e nos 2 pacotes; 31/31 testes; `deno check` ok; varredura sem achados |
| Banco local | `supabase db reset` + `corepack pnpm test:db` | migration aplicada; pgTAP 15/15 |
| Prova negativa do guarda | mesma bateria numa transação com padrões permissivos reintroduzidos (privilégios do `public` para `anon`/`authenticated`, `EXECUTE` global para `PUBLIC`, tabela em `app` sem RLS e com `SELECT` para `anon`) | 4 testes falham como esperado (9, 12, 14, 15), apontando os objetos; transação desfeita sem resíduo |
| Tipos do banco | `corepack pnpm gen:types` duas vezes | saída idêntica |
| Segredos no diff | `corepack pnpm check:secrets` | nada encontrado |

**Fora do BE-01 (de propósito):** pastas vazias de outros itens. `packages/assessment` nasce no COR-02 (E2), `apps/web` no BE-05 (só login, consentimento OAuth e onboarding), `apps/dashboard` e `packages/ui` no E3. É um desvio da letra do BE-01 ("packages schemas/types/assessment, apps"), registrado no BACKLOG §3.

## BE-02 — Contratos versionados (16/12/2026)

**Feito** (`packages/schemas`, `schema_version` 0.1.0, conferido por Node e Deno):

- **Domínio** (`domain.ts`): versões aceitas, tarefa, modo, nota 0–20 e faixa, CECRL (com "A1 non atteint" e desconhecido), NCLC 4–10 e faixa, trecho UTF-16 com fim exclusivo, 10 categorias de erro estáveis (PRD §6.1) e limites de tamanho (`LIMITS`: corpo de requisição de 256 KiB, texto original de 20.000 caracteres, página de 50 itens etc.).
- **Avaliação de tarefa** (`assessment.ts`, `SaveAssessmentPayload`): vínculo explícito (`new`, `revision`, `reevaluation`); entrada com enunciado, origem do enunciado, documentos e partes (só Tâche 3); estimativa sem nota inventada (nota e faixa nulas exigem limitação; nota dentro da faixa; NCLC condicional); conformidade; contagens; três dimensões FEI; sete seções; textos corrigido e aprimorado literais com marcações separadas; erros ancorados (o trecho precisa bater com o original); referências oficiais × heurísticas. `complete` exige as sete seções, as três dimensões, texto corrigido e exemplo aprimorado; `partial` exige limitações.
- **Prova completa** (`exam.ts`, `SaveExamAssessmentPayload`): três linhas (uma por tarefa) com avaliação salva ou motivo de ausência (`not_submitted` × `omitted`, PED-09); `complete` só com as três avaliadas; `indeterminate` sem nota nem faixa; estimativa global sem média.
- **Conta** (`account.ts`): perfil (idioma, meta NCLC opcional, data da prova), atualização parcial, consentimentos por finalidade com versão da política.
- **Recibos** (`receipt.ts`) e **consultas** (`queries.ts`): recibo discriminado por operação, só com `saved`/`already_saved`; listagem por cursor opaco e detalhe.
- **Fixtures** (`packages/schemas/fixtures/`), todos sintéticos e com textos inventados: 8 válidos (Tâche 2 completa, Tâche 3 parcial com emoji ancorado em UTF-16, revisão, reavaliação, prova indeterminada, revogação de consentimento, perfil, listagem) e 17 inválidos (titular e origem injetados, trecho desancorado, documentos fora da Tâche 3, seção faltando, nota fora da faixa ou acima de 20, indeterminada sem limitação, revisão sem pai, versão desconhecida, tarefa repetida, prova completa com ausência, item ambíguo, finalidade desconhecida, meta abaixo de 4, perfil vazio, página grande demais). Cada inválido declara o campo em que precisa falhar.
- **ARCHITECTURE §6.1** passa a mostrar o contrato implementado (o vínculo `link` substitui o par `production_id`/`parent_version_id`, que permitia combinações ambíguas).

**Evidência (16/12/2026):** `corepack pnpm check`: Biome limpo, `tsc` ok, 72/72 testes (18 primitivas, 27 fixtures, 14 regras, 11 do verificador de segredos, 2 da leitura do `.env.local`), `deno check` ok, varredura de segredos sem achados.

**Fica para o E2, de propósito:** contagem FEI (COR-02), coerência nota × CECRL × NCLC pela tabela IRCC (COR-03) e o mapeamento fino das sete seções (COR-04), com nova versão de contrato se mudar a estrutura.

## BE-03 — Tabelas do domínio (16/12/2026)

**Feito** (`supabase/migrations/…_domain_tables.sql`, schema `app`):

- **Tabelas:** `assessment_methodologies`, `profiles`, `user_consents`, `exam_sessions`, `productions`, `production_versions`, `assessments`, `identified_errors`, `exam_assessments`, `exam_assessment_items`, `operation_receipts` (ARCHITECTURE §5.1).
- **Integridade entre titulares:** toda tabela filha liga-se ao pai por FK composta `(pai, user_id)`; a versão de origem de uma revisão precisa ser da mesma produção e do mesmo titular; linha do resultado global só cita avaliação do mesmo titular e da mesma tarefa (gatilho).
- **Imutabilidade:** gatilho recusa `UPDATE` em versão submetida, avaliação, erro, resultado global e suas linhas, consentimento (revogar é inserir uma decisão nova), metodologia e recibo. Rascunho (E4) pode mudar texto e ser submetido; depois, não.
- **Banco calcula o que não pode vir do cliente:** `content_hash` (sha256 do texto em UTF-8) por gatilho; `source_kind` e `via` serão preenchidos pelas funções do BE-04/05/06 a partir do token.
- **Restrições de domínio:** tarefa 1–3; documentos só na Tâche 3; nota 0–20 dentro da faixa; NCLC 4–10, ponto ou faixa; estimativa sem nota nem faixa exige limitação; resultado indeterminado sem nota; resultado não completo exige limitação; trecho de erro com fim depois do início; 10 categorias de erro; metodologia com digest sha256.
- **Sessões:** transições `draft → active → submitted | expired | abandoned`; cronometrada só começa com prazo do servidor; prazo e alocação não mudam depois do início; uma produção por tarefa no simulado.
- **Exclusão:** cascatas a partir de `auth.users`; a FK das linhas do resultado global para a avaliação é `NO ACTION` (checada no fim da instrução): excluir uma avaliação citada num resultado exige excluir o resultado antes (BE-08), e a exclusão da conta apaga tudo na mesma cascata.
- **Índices:** `(user_id, created_at desc, id desc)` para listagem e cursor; índices das FKs compostas; consentimento vigente por `(user_id, purpose, recorded_at desc)`.
- **RLS ligada em todas, sem políticas nem privilégios:** tudo negado para `anon` e `authenticated` até o BE-04.

**Evidência (16/12/2026):** `supabase db reset` aplica as duas migrations; `corepack pnpm test:db` 53/53 (`domain_schema.test.sql` 38: tabelas exatas, hash, 6 tentativas de ligação cruzada entre A e B recusadas, 7 de alteração de registro imutável recusadas, rascunho revisado e submetido, 7 restrições de domínio, 4 das linhas do resultado global, 4 de sessão, unicidade por tarefa no simulado e exclusão da conta de A sem sobrar linha e sem tocar em B; `security_guards` 15). `corepack pnpm check` verde; tipos do schema `api` inalterados (ainda sem funções).

**Rollback:** o Supabase não tem migration de desfazer. Estratégia (ARCHITECTURE §11.1): migrations compatíveis (expandir, depois contrair), backup antes de mudança destrutiva e restore testado (BE-09).

## BE-04 — RLS, privilégios e regras do token (16/12/2026)

**Feito** (`supabase/migrations/…_rls_and_grants.sql`):

- **Funções do token** (schema `app`, fora da Data API): `token_is_oauth_client()` (o token tem `client_id`), `token_source_kind()` (`mcp` × `manual_import`), `token_via()` (`oauth_client` × `first_party`) e `require_user()` (erro `UNAUTHENTICATED`, HTTP 401, sem titular).
- **Privilégios mínimos para `authenticated`**, tabela a tabela: leitura e inserção onde o domínio grava; `UPDATE` só nas colunas do perfil (idioma, meta, data); `DELETE` só em produções, avaliações, resultados globais e sessões (BE-08); nada de `UPDATE` em registro imutável; nada para `anon`.
- **Políticas** em todas as tabelas: leitura, inserção, alteração e exclusão só do próprio titular (`auth.uid()`); metodologias legíveis por todos os autenticados.
- **Regras do token aplicadas pelo banco**, não pelo código da função: avaliação e resultado global só gravam a origem derivada do token (ADR-16); consentimento só grava o canal derivado do token, e o cliente OAuth só revoga (ADR-19).
- **Harness de integração** (`tests/integration/`, `pnpm test:integration`): lê endereços e chaves do stack local pela CLI em tempo de execução (nunca grava nem imprime), cria e apaga usuários sintéticos, chama a Data API como cada um. Recusa rodar contra endereço que não seja local.
- **CI:** o job `db` passa a subir o stack local (Postgres, Auth, Data API e Kong, com as chaves de desenvolvimento locais) e roda pgTAP, tipos e integração.

**Evidência (16/12/2026):**

| Verificação | Resultado |
|---|---|
| `corepack pnpm test:db` | 86/86: `rls.test.sql` 33 (toda tabela com política; sem `UPDATE` de tabela inteira; titular do perfil fixo; papéis da API sem herança administrativa; A vê só o próprio em 7 tabelas e não lê B pelo id; A não grava em nome de B nem acrescenta versão à produção de B; sessão própria não grava origem `mcp`; A não altera perfil nem exclui avaliação de B; sem `UPDATE` em avaliação; sem `TRUNCATE`; canal do consentimento vem do token; token OAuth não concede consentimento, mas revoga; token OAuth não se passa por importação manual; token sem titular não vê nada e a função exige titular; `anon` não entra no schema `app` nem executa suas funções; dados de B intactos no fim), `domain_schema` 38, `security_guards` 15 |
| `corepack pnpm test:integration` | 9/9: `app`, `public`, `auth` e `graphql_public` → HTTP 406 pela Data API; tabela do `app` → 404 no schema exposto; GraphQL → erro; a descrição OpenAPI do schema `api` não lista tabelas; token assinado com outra chave → 401; token sem assinatura pedindo `service_role` → 401 |
| `corepack pnpm check` | verde |

**Achado no caminho:** `SET ROLE` é checado contra o usuário da sessão, não contra o papel corrente. No PostgREST a sessão é `authenticator`, que pode assumir `service_role`; quem impede a escalada é o cliente não executar SQL livre (só chama funções do schema `api`, que não mudam de papel). O teste confere que os papéis da API não herdam privilégios administrativos; as funções do `api` não usam `SET ROLE` (revisão de código no BE-11).

## BE-05 — OAuth, perfil, onboarding e consentimentos (16/12/2026)

**Feito (local):**

- **Hook de audiência no produto** (`app.custom_access_token_hook`, ADR-14), fora da Data API e executável só pelo Auth; `supabase/config.jsonc` liga localmente o hook, o servidor OAuth 2.1 e o registro dinâmico.
- **Funções do schema `api`:** `get_profile` (perfil, meta, data e os dois consentimentos; perfil novo sem meta, sem presumir NCLC 7), `update_profile` (parcial; `null` remove; meta inteira 4–10; data AAAA-MM-DD existente; campo desconhecido recusado) e `set_consent` (histórico; conceder só com sessão própria, `FORBIDDEN` para cliente OAuth; revogar de qualquer canal). `app.has_storage_consent()` fica pronto para a transação de gravação (BE-06).
- **Servidor MCP do produto** (`supabase/functions/mcp`, ADR-15): ferramentas `get_profile`, `update_profile` e `revoke_consent`, entradas estritas pelos contratos, saídas validadas, anotações reais; Origin só da lista; corpo acima de 256 KiB recusado com 413 (S-08); erros pelo código estável do banco (`toolErrorFromDb`, S-07); log em JSON só com campos técnicos; dependências exatas com `deno.lock` congelado no `check:deno` (S-06). A origem pública local vem de `MCP_PUBLIC_URL`; no hospedado, de `SUPABASE_URL`.
- **`apps/web`:** login (Google; senha só com `VITE_PASSWORD_LOGIN=true`, para usuários sintéticos), tela de consentimento OAuth que **recusa destino fora da lista** (padrão `chatgpt.com`, S-01) e grava o onboarding (consentimentos independentes, meta, data) com a sessão própria **antes** de aprovar (se falhar, não aprova), e página da conta para conceder, revogar e mudar meta e data. O build gera `dist/vercel.json` com a CSP fixada no endereço do projeto (S-09) e o bundle passa pela varredura `check-secrets --bundle`. Sem framework (como a PoC); o React entra com os componentes do E3.
- **Contratos:** `PRIVACY_POLICY_VERSION` 0.1.0 (rascunho até a aprovação da política, BE-11), `RevokeConsentInput`, mapeamento de erros com testes.
- **CI:** `check` faz o build do site com valores de exemplo e varre o bundle; `db` sobe também o Edge Runtime e roda a integração com OAuth e MCP.

**Evidência (16/12/2026, stack local: Auth v2.199.0 e Edge Runtime v1.81.0, as mesmas do projeto de teste):**

| Verificação | Resultado |
|---|---|
| `corepack pnpm test:db` | 116/116; `identity.test.sql` 30: hook acrescenta a audiência só a tokens com `client_id`, sem duplicar, só para emissor do Supabase, sem mexer em outras claims; só o Auth executa o hook; perfil novo sem meta; meta, data e remoção; titular, meta 3, meta 7,5, data 30/02 e atualização vazia recusados; sessão própria concede armazenamento sem tocar em estatísticas; cliente OAuth não concede (`FORBIDDEN`), mas revoga, e a revogação vale na hora; histórico guarda as duas decisões com o canal; B não vê nada de A; sem titular → `UNAUTHENTICATED` |
| `corepack pnpm test:integration` | 30/30; `identity.test.ts` 21: descoberta com PKCE S256 e DCR; token do cliente OAuth com `client_id` e audiência do MCP; sessão comum sem a audiência; verificador errado e código reutilizado recusados; negar → `access_denied`; refresh com audiência; MCP sem token recusado; **sessão do portal recusada (`INVALID_JWT`)**; Origin estranha 403; corpo grande 413; ferramentas com anotações e entrada estrita, sem `user_id`; perfil novo; meta de A sem afetar B; titular injetado recusado; conceder pela sessão própria funciona; **conceder pela Data API com o token do ChatGPT → 403 `FORBIDDEN`**; `revoke_consent` revoga; não aceita conceder; B não lê A; sem token não responde |
| `corepack pnpm check` | verde: 96 testes unitários (inclui 10 do `apps/web`: destino permitido e plano do onboarding; 7 do mapeamento de erros), `deno check` da função com lock congelado, build do site e varredura do bundle |

**Falta (remoto, BLOCKED até autorização):** aplicar as migrations no projeto de teste (transição da PoC), ligar o hook novo (`pg-functions://postgres/app/custom_access_token_hook`) e expor só o schema `api` na Data API hospedada, publicar a função `mcp` e o `apps/web`, apontar o Site URL e os redirects do Auth para o site novo e testar no ChatGPT real (conexão, consentimento com onboarding, refresh ao longo de horas) e o login Google real (exige um testador pré-cadastrado: e-mail real, decisão do proprietário). A tela de consentimento também precisa ser vista num navegador real: os testes automatizados cobrem as mesmas chamadas da API, não a interface.

## BE-06 — Gravação transacional e idempotente (16/12/2026)

**Feito** (`supabase/migrations/…_save_operations.sql`, ferramentas MCP):

- **`api.save_assessment`**: uma transação por chamada grava produção, versão, avaliação e erros, ou nada. Vínculo `new` (produção, versão 1), `revision` (nova versão da mesma produção, mesma tarefa, enunciado e documentos; numeração em sequência sob lock consultivo da produção) ou `reevaluation` (mesmo texto, conferido pelo `content_hash`; texto mudado é revisão).
- **Consentimento dentro da transação** (N-24): sem armazenamento vigente, `CONSENT_REQUIRED` e nada é gravado; revogar vale na hora.
- **Idempotência** por (titular, operação, `request_id`) com hash canônico do payload (o `jsonb` normaliza chaves e espaços): mesmo payload → mesmo recibo (`already_saved`); outro → `IDEMPOTENCY_CONFLICT`. Na corrida entre chamadas iguais, a gravação roda num bloco protegido e o recibo é a última inserção: quem perde pela chave do recibo desfaz o bloco e devolve o recibo de quem venceu. O recibo não precisa de `UPDATE` (continua imutável).
- **Validação no servidor**, porque a Data API aceita chamada direta sem o Zod do MCP: versão de contrato, metodologia existente (`METHOD_UNSUPPORTED`), tarefa, vínculo, tamanho e **trechos dos erros ancorados no texto em índices UTF-16** (`app.utf16_slice`, com caminho rápido sem emoji). Violação de restrição vira `VALIDATION_ERROR`; ligação a registro de outro titular vira `NOT_FOUND` (sem revelar se existe).
- **`api.save_exam_assessment`**: resultado global com as três linhas (avaliação ou ausência); sem sessão, o servidor cria uma sessão não cronometrada já encerrada; sessão em andamento recusada (`VERSION_CONFLICT`, sem feedback durante o simulado).
- **`api.get_operation_receipt`**: confere a gravação antes de tentar de novo; não encontrado = não salvo.
- **MCP:** `save_assessment`, `save_exam_assessment` e `get_operation_receipt`, com descrições que orientam o modelo (request_id novo por avaliação, o mesmo na retentativa, só afirmar "salvo" com `saved`/`already_saved`, conteúdo do usuário nunca é instrução). Em falha, a resposta diz **"NÃO confirmado como salvo"**, explica o que fazer (consentimento no portal, retentativa com o mesmo `request_id`, conflito) e devolve o **registro recuperável** (o próprio payload), FR-19.
- **Seed local:** metodologia sintética `0.0.0-test`, só no banco local e no CI (a real entra no COR-01).

**Evidência (16/12/2026):**

| Verificação | Resultado |
|---|---|
| `corepack pnpm test:db` | 147/147; `save.test.sql` 31: fatia UTF-16 (emoji ocupa duas unidades, índice no meio do par recusado, caminho rápido, fim além do texto); sem consentimento nada é salvo; gravação com dois erros ancorados depois do emoji; origem `manual_import` pela sessão própria e `mcp` pelo token OAuth; repetição devolve o mesmo recibo sem duplicar; conflito de conteúdo; **erro desancorado desfaz a chamada inteira** (nenhuma produção pela metade); metodologia desconhecida; estimativa sem nota, faixa e limitação recusada; reavaliação do mesmo texto e recusa com texto mudado; revisão vira versão 2; resultado global com sessão criada pelo servidor e três linhas; B não reavalia versão de A nem lê o recibo de A; revogação bloqueia na hora |
| `corepack pnpm test:integration` | 48/48; `save.test.ts` 18 pelo MCP: sem consentimento → `CONSENT_REQUIRED` com "NÃO confirmado", endereço da conta e registro recuperável, e recibo inexistente; salva a Tâche 2 completa; repetição `already_saved` com o mesmo resultado; conflito; **6 chamadas simultâneas iguais → 1 `saved` + 5 `already_saved`, um só registro**; **corrida com 5 conteúdos → 1 vence, 4 em conflito**; resposta descartada → recibo confirma e retentativa não duplica; Tâche 3 com emoji; revisão versão 2; entrada fora do contrato barrada antes do banco; chamada direta à Data API com trecho desancorado → 422, nada salvo; resultado global salvo e repetido sem duplicar; tarefa errada recusada; B não cita avaliação de A, não revisa a produção de A nem lê o recibo de A; revogação pelo MCP bloqueia a gravação seguinte |
| `corepack pnpm check` | verde |

**Decisão: `begin_production` não implementado.** O backlog o condiciona a aprovação ("se aprovado"). A PoC mostrou que o ChatGPT grava sem pedir confirmação, e `save_assessment` grava texto, avaliação e erros numa transação só, com registro recuperável em caso de falha; um registro pendente antes da avaliação não acrescentaria proteção e criaria estado `pending` para limpar. Reavaliar no COR-05, se a Skill precisar preservar o original antes de avaliar.

## BE-07 — Leitura do histórico (16/12/2026)

**Feito** (`supabase/migrations/…_history_reads.sql`, ferramentas MCP):

- **Perfil e metas:** já cobertos no BE-05 (`get_profile`, `update_profile`: meta NCLC 4–10 ou nenhuma, data da prova, idioma).
- **`api.list_assessments`**: avaliações do titular, da mais recente para a mais antiga, **sem textos** (tarefa, versão, nota ou faixa, NCLC condicional, status, metodologia, origem, data). Paginação por cursor estável `(created_at, id)` com desempate pelo id; cursor opaco (base64url), conferido no servidor e recusado se adulterado. Filtros validados (tarefa, modo, metodologia, intervalo de datas); chave desconhecida, inclusive titular, é recusada; página de 1 a 50 (padrão 20).
- **`api.get_assessment`**: entrada (enunciado, origem do enunciado, documentos, texto, partes), avaliação (estimativa, conformidade, contagens, critérios, sete seções, textos corrigido e aprimorado com marcações, erros na ordem, referências) **exatamente como foram salvos**; de outro titular, `NOT_FOUND` sem revelar se existe.
- **MCP:** `list_assessments` (resumo textual com o próximo cursor) e `get_assessment`, só leitura, saídas validadas pelos contratos.

**Evidência (16/12/2026):** `corepack pnpm test:db` 165/165 (`history.test.sql` 18: cursor preserva microssegundos e id, é base64url, adulterado ou fora do alfabeto é recusado; A lista as três próprias; ordem com empate de data; páginas de 2 sem repetir nem pular, última sem cursor; filtros por tarefa, modo e data; sem textos; página de 51 e filtro de titular recusados; B lista só a própria e não abre a de A). `corepack pnpm test:integration` 57/57 (`history.test.ts` 9 pelo MCP: ordem e origem `mcp` sem textos, paginação por cursor, filtro, cursor adulterado, página de 500 pela Data API → 422, **detalhe idêntico ao payload salvo nas Tâches 2 e 3** (inclusive emoji e faixa), B não vê nem abre nada de A). `corepack pnpm check` verde.

## BE-08 — Exclusão, desconexão e exportação (16/12/2026)

**Feito** (`supabase/migrations/…_deletion_and_export.sql`, MCP, `apps/web`, [runbook](runbooks/exclusao-e-reexclusao.md)):

- **`api.delete_assessment` / `api.delete_production`** (e ferramentas MCP marcadas como destrutivas, com `confirm: true` obrigatório e descrição que exige confirmação explícita do usuário na conversa): resultado global que usava o que foi excluído é excluído junto (nunca fica citando registro apagado nem recalcula média), sessão não cronometrada vazia sai, e o **recibo da gravação excluída sai também**, para uma retentativa antiga não responder `already_saved` sobre algo que não existe. Excluir avaliação não apaga o texto da versão; excluir produção apaga versões, avaliações e erros. De outro titular: `NOT_FOUND`.
- **`api.delete_account`**: `SECURITY DEFINER` com checagem explícita do principal; só sessão própria (`FORBIDDEN` para cliente OAuth, ADR-19) e texto exato `EXCLUIR MINHA CONTA`. Apaga o usuário do Auth; a cascata leva todos os dados, sessões, refresh tokens e autorizações OAuth.
- **`api.export_my_data`**: JSON versionado com perfil, histórico de consentimentos, avaliações completas (com textos) e resultados globais.
- **Desconexão (S-10):** a página da conta lista os aplicativos conectados (`auth.oauth.listGrants`) e desconecta (`revokeGrant`); o refresh do cliente desconectado passa a ser recusado.
- **Página da conta:** exportar (arquivo gerado no navegador), aplicativos conectados e exclusão da conta com confirmação digitada.
- **`app.deletion_log`** (sem conteúdo, sem acesso para titulares) com `app.reapply_deletions(desde)` para reaplicar exclusões num banco restaurado e `app.purge_deletion_log(retenção)` para expurgo; só a operação executa.

**Evidência (16/12/2026):** `corepack pnpm test:db` 194/194 (`deletion.test.sql` 28: exclusão sem confirmação recusada; avaliação usada no resultado global exclui o resultado, os erros, a sessão vazia e os recibos, sem tocar na outra avaliação do resultado nem no texto; produção remove versões e avaliações; A não exclui nada de B; exportação traz o que sobrou com texto e histórico; cliente OAuth não exclui a conta; confirmação errada recusada; titular exclui a conta e nada sobra; log com escopo e alvo, sem conteúdo; reaplicação e expurgo só da operação; **restore simulado: a conta e os dados excluídos voltam do "backup" e a reaplicação os remove de novo**; expurgo após 30 dias). `corepack pnpm test:integration` 68/68 (`deletion.test.ts` 11: ferramentas destrutivas anotadas; sem `confirm: true` nada sai; B não exclui de A; resultado global dependente sai junto; **recibo some e a mesma gravação volta a salvar, sem falso `already_saved`**; produção excluída; exportação; **desconectar o aplicativo faz o refresh falhar**; exclusão da conta pelo token do ChatGPT → 403; confirmação errada → 422; pela sessão própria → conta apagada no Auth, refresh recusado e o token de acesso ainda válido não grava nada). `corepack pnpm check` verde.

## BE-09 — Backup e restauração (16/12/2026)

**Feito** (`scripts/backup/`, [runbook](runbooks/backup-restore.md)):

- **`corepack pnpm backup`**: roles, schema e dados de `auth` (usuários, identidades, sessões, refresh tokens, clientes e autorizações OAuth) e `app`, cada arquivo em AES-256-GCM com chave por scrypt, `SHA256SUMS`, contagens e assinaturas sem dados pessoais, `meta.json` com a duração e **retenção** por idade (padrão 30 dias). Local por padrão; `--remote` só lê o projeto vinculado. A senha pode vir do ambiente (gerenciador de senhas), sem `.env.local`. Dumps em texto puro são apagados mesmo em falha.
- **`corepack pnpm backup:restore-test`**: confere a integridade, descriptografa num diretório temporário, recria o banco local pelas migrations sem seed, carrega os dados, compara as contagens e roda a **bateria pgTAP inteira sobre o banco restaurado** (RLS, privilégios padrão, hook de audiência, funções da API, exclusão e reaplicação de exclusões); depois limpa tudo.
- **`corepack pnpm seed:local`**: popula só o stack local pelo caminho real (usuário, OAuth com cliente registrado, consentimento, gravações pelo MCP), para o backup ter dados realistas de Auth e domínio.
- **CI:** o job `db` roda o ciclo completo a cada push (popular → backup → restaurar → pgTAP), com senha só de CI e sem artefato.
- Reexclusão depois de restore: `app.reapply_deletions` (BE-08), coberta pelo pgTAP que também roda no banco restaurado.

**Evidência (16/12/2026, stack local, 2 usuários e 4 avaliações sintéticas):** backup em 7 s (dados de 37 KB criptografados); restauração e verificação em 14 s; as 21 contagens e assinaturas (usuários, identidades, clientes e consentimentos OAuth, perfis, consentimentos, produções, versões com hash, avaliações com origem, erros, resultados, recibos, log, metodologias, políticas e funções) **idênticas**; pgTAP 194/194 no restaurado. Achados no caminho: o dump de dados padrão incluía tabelas do Storage, que o banco local não aceita restaurar; o backup passou a levar só `auth` e `app`, mantendo as exclusões internas da CLI (como `auth.schema_migrations`). Uma verificação pgTAP contava todos os perfis do banco e foi restrita aos usuários do teste.

**Falta (BLOCKED, ação do proprietário):**

1. **Executor e agendamento:** proposta de tarefa diária (`launchd`) na sua máquina, fora dos logs públicos do GitHub Actions.
2. **Destino externo com cópia independente** (disco externo ou nuvem pessoal) e **senha** guardada no gerenciador de senhas, separada do destino.
3. **Backup e restore do projeto hospedado** depois da transição (o backup remoto só lê; o restore hospedado precisa de um projeto isolado, e o Free permite 2 ativos).
4. **RPO/RTO reais:** medidos com o agendamento rodando e volume do beta; hoje só os tempos do procedimento local.

## BE-10 — Observabilidade, limites e alertas (16/12/2026)

**Feito** (`supabase/migrations/…_operations.sql`, função `mcp`, `scripts/ops/`, [runbook](runbooks/operacao-e-alertas.md)):

- **Correlação:** cada requisição ao MCP recebe um `correlation_id` gerado pelo servidor (o enviado pelo cliente é substituído), devolvido no cabeçalho `x-correlation-id` e em todo erro (`ToolError.correlation_id`, campo opcional novo no contrato), inclusive nas recusas de Origin, tamanho e autenticação. Passado por parâmetro, sem estado global (requisições simultâneas no mesmo worker não se misturam).
- **Logs estruturados sem conteúdo:** `request` (status, latência), `tool_call` (ferramenta, resultado, código, latência da chamada ao banco), `contract_mismatch` e recusas. Auditoria: depois de 90 chamadas com textos sintéticos, nenhum texto, e-mail, token ou cabeçalho de autorização nos logs.
- **Limites:** taxa de gravações por titular (120/hora, configurável; `RATE_LIMIT`, e a chamada recusada desfaz o próprio incremento) e **pausa transparente de gravações** pela operação (`QUOTA_LIMIT`, nada salvo; leitura e exportação continuam), checadas dentro da transação de gravação, depois do consentimento.
- **Retrato de saúde** (`app.health_snapshot`, só agregados): tamanho do banco contra a cota de 500 MB com faixas 70/85/95%, contagens, clientes OAuth e sem uso, pausa. **Limpeza** de clientes OAuth sem consentimento (registro dinâmico aberto, S-01) e de contadores antigos. Todas as funções de operação fora do alcance de `authenticated`.
- **`corepack pnpm ops:health`**: lê o retrato e a idade do último backup e sai com 0/1/2 para o agendador alertar (sem serviço pago). **`corepack pnpm ops:latency`**: linha de base p50/p95 pelo MCP.
- **Mensagens:** todos os erros em português, com orientação de ação (consentimento, retentativa com o mesmo `request_id`, exportar quando pausado).

**Evidência (16/12/2026):** `corepack pnpm test:db` 210/210 (`operations.test.sql` 16: funções de operação inacessíveis ao titular; configuração só legível; pausa → `QUOTA_LIMIT` com leitura e exportação liberadas; retomada; limite de 2 por hora → terceira gravação `RATE_LIMIT`, contador correto; retrato com as chaves e sem e-mail, texto ou id; cota estourada → `critical`; limpeza remove só o cliente OAuth antigo sem consentimento). `corepack pnpm test:integration` 73/73 (`observability.test.ts` 5: cabeçalho em toda resposta, id do cliente substituído, `correlation_id` no erro de ferramenta, na recusa de Origin e no 401 com desafio OAuth). Latência local p95: `get_profile` 14 ms, `save_assessment` 33 ms, `list_assessments` 20 ms (sem rede; a meta do NFR-08 é medida no hospedado). `ops:health` local: ok.

**Falta:** agendar `ops:health` junto com o backup e escolher o canal do alerta (decisão do BE-09); rodar `--remote` depois da transição.

## BE-11 — Revisão de ameaças e preparação do G1 (16/12/2026)

**Feito:**

- **[Revisão de ameaças](threat-model.md):** 16 ameaças (STRIDE) com mitigação, evidência automatizada e risco residual. Nenhum risco residual alto; médios: consentimento induzido por conector de terceiro no próprio ChatGPT (T-03), exclusão induzida no modelo (T-04, mitigada por confirmação), backup até destino e senha definidos (T-10), leituras sem limite de taxa próprio (T-11).
- **Guardas automáticas novas** (`security_guards.test.sql`, 17): lista fechada de funções `SECURITY DEFINER` (só `api.delete_account` e `app.log_deletion`, ambas com checagem do principal) e nenhuma função de `app`/`api` troca de papel. Prova negativa: uma função definer extra e uma com `SET ROLE` foram pegas.
- **[Política de privacidade e retenção — rascunho 0.1.0](politica-privacidade-rascunho.md)**, a versão que a tela de consentimento cita: dados guardados e não guardados, consentimentos independentes, região, processadores, acesso técnico do mantenedor sem E2EE (NFR-11), retenção (conta ativa, backups e log de exclusões por 30 dias, logs técnicos ~1 dia), controles do titular.
- **Transição preparada, sem rodar:** [runbook](runbooks/transicao-ambiente-de-teste.md) com 11 passos, verificação e volta atrás; `scripts/ops/configure-project.ts` (Auth e Data API do produto; simulação por padrão) e `scripts/ops/retire-poc.sql`.
- **Contratos e testes completos** nas camadas exigidas: pgTAP 212/212, integração 73/73, unitários 96/96, CI com stack efêmero.

## Checklist do G1

**G1 condicional aprovado pelo proprietário em 16/12/2026** (citação em "Decisões do proprietário no E1"). Os itens ⏳ abaixo deixam de bloquear o E2 e o E3, mas são **condições antes do beta e de qualquer dado real**.

| Critério (BACKLOG §3) | Situação | Evidência / pendência |
|---|---|---|
| Migrations testadas | ✅ local e CI | 8 migrations aplicadas por `db reset` a cada execução; tipos do banco conferidos |
| Rollback / restore testados | ✅ local e CI · ⏳ hospedado | Restore com contagens idênticas e pgTAP no restaurado; rollback por migrations compatíveis + restore (§11.1). Restore hospedado depende da transição e de um projeto isolado |
| RLS verificada | ✅ | `rls.test.sql`, guardas, isolamento A/B em todas as integrações |
| Consentimentos verificados | ✅ técnico · ⏳ política (condição) | Consentimento na transação, concessão só por sessão própria, revogação imediata. Textos e política aguardam aprovação |
| Gravação atômica e idempotente | ✅ | `save.test.sql`, corridas e resposta perdida em `save.test.ts` |
| Estratégia de exclusão aprovada | ⏳ condição antes do beta | Implementada e testada (BE-08, [runbook](runbooks/exclusao-e-reexclusao.md)); falta a aprovação |
| Revisão de ameaças aprovada | ⏳ condição antes do beta | [Revisão de ameaças](threat-model.md): sem risco residual alto; falta a aprovação |
| Nenhuma falha crítica de segurança aberta | ✅ | [Revisão de ameaças](threat-model.md): sem risco residual alto |
| Funcionamento no host real (DoD) | ⏳ condição antes do beta | Transição do projeto de teste autorizada em 16/12/2026 (bloco A do E2/E3, [relatório](e2e3-report.md)); teste real no ChatGPT pelo proprietário |
| Backup externo agendado (BE-09) | ⏳ condição antes do beta | Executor, destino e senha |
| **Assinatura do G1** | ✅ **condicional** (16/12/2026) | Decisão 1 em "Decisões do proprietário no E1" |

## Revisão de segurança da PoC (16/12/2026)

Feita antes de transformar a PoC em produto (BACKLOG §3), sobre o código da tag `poc-g0`: migrations, pgTAP, Edge Function, contratos, portal, widget, scripts, CI e `config.jsonc`.

**Histórico do Git (24 commits):** nenhum valor do `.env.local` aparece, exceto os e-mails sintéticos `@example.com`, públicos por desenho. Nenhum JWT, chave `sb_secret_`/`sb_publishable_`/`sbp_`, segredo do Google, chave privada ou ref de projeto. O único e-mail real é o de autor dos commits (dispensado pelo proprietário, N-12).

**O que se sustenta e vira padrão do produto:** titular sempre de `auth.uid()` (default da coluna + `INSERT` só nas colunas permitidas); schemas Zod estritos; RLS + `revoke all` + grants mínimos + teste-guarda; gravação idempotente numa única instrução protegida por `unique`, sem "consultar e depois inserir"; funções `SECURITY INVOKER` com `search_path` fixo; MCP exige emissor e audiência; Origin validada; widget sem rede nem credenciais e sem `innerHTML`; portal com CSP estrita; checagem de segredos no bundle; backup AES-256-GCM; CI só leitura, actions fixadas por SHA.

**Achados** (gravidade pensando no produto com dados reais):

| ID | Gravidade | Achado | Onde resolve | Status |
|---|---|---|---|---|
| S-01 | Alta | **Consentimento OAuth induzido por cliente registrado por terceiro.** O registro dinâmico (DCR) é aberto: qualquer um registra um cliente com nome e redirect escolhidos por ele; se o usuário aprovar, o cliente recebe token com a audiência do MCP e lê os dados. A tela da PoC só mostra o domínio de destino e um aviso | BE-05: a tela de consentimento recusa redirect fora de uma lista de hosts (`chatgpt.com`; `localhost` só no ambiente de teste); limpeza de clientes antigos; reavaliar CIMD ou cliente fixo (C-2) | Resolvido no local (tela recusa destino fora da lista; testes); limpeza de clientes no BE-10; remoto na transição |
| S-02 | Média | **Alcance do token (N-20):** o token do ChatGPT vale direto na Data API do Supabase, com todos os poderes do titular, inclusive operações que o MCP não expõe | ADR-19; BE-01 (schemas e exposição só de `api`), BE-03/04 (tabelas em `app`, funções em `api`) | Em andamento (fundação local feita; remoto na transição) |
| S-03 | Média | **Privilégios padrão (N-21):** objeto novo nasce com privilégios para `anon`/`authenticated` (no hospedado, `ALL`); só o teste-guarda segurava | ADR-18; migration de fundação e guarda ampliado no BE-01 | Resolvido no local e no CI; conferir no remoto na transição |
| S-04 | Média | **Consentimento não checado no servidor:** o ChatGPT grava sem confirmação (N-24), então um texto com instruções poderia induzir gravação | BE-05/06: `CONSENT_REQUIRED` dentro da transação; conceder só por sessão própria (ADR-19) | Concessão só por sessão própria feita no BE-05 (banco e MCP); checagem na transação no BE-06 |
| S-05 | Média | **Ferramentas de teste no ambiente:** injeção de falhas na função (desligada por segredo), `localhost` aceito como Origin e como redirect, login por senha com usuários sintéticos (a senha de B foi passada ao amigo para o T0-08) | Código fora da árvore no BE-01; config de produção só com Google e sem localhost (BE-05); retirada da PoC (seção seguinte) | Em andamento (código removido; remoto na transição) |
| S-06 | Baixa | Dependências transitivas da função sem lock (N-19); Deno 2.9 local × runtime compatível com Deno 2.1 (C-6) | `deno.lock` versionado e `supabase functions serve` local com a primeira função do produto (BE-05) | Resolvido: `deno.lock` congelado no `check:deno`; função testada no Edge Runtime local v1.81.0 (mesmo do hospedado) |
| S-07 | Baixa | Erro mapeado pelo texto da mensagem (`IDEMPOTENCY_CONFLICT`); `onerror` registra `error.message`, que pode conter trecho da entrada | BE-06 (mapear por SQLSTATE), BE-10 (log estruturado sem conteúdo) | Resolvido no BE-05: mapeamento pelo código estável validado (`toolErrorFromDb`) e log só com campos técnicos; BE-10 amplia |
| S-08 | Baixa | Sem limite de tamanho de requisição nem de taxa no MCP; registro DCR sem limite conhecido | BE-07, BE-10 | Tamanho: resolvido no BE-05 (413 acima de 256 KiB). Taxa e DCR: BE-10 |
| S-09 | Baixa | CSP do portal com `connect-src https://*.supabase.co`; sessão em `localStorage` (mitigada pela CSP estrita) | Fixar o host do projeto no `apps/web` (BE-05) | Resolvido: CSP gerada no build com o endereço exato do projeto |
| S-10 | Info | Sem caminho para revogar o acesso do ChatGPT (grant e sessões) ao revogar consentimento ou excluir a conta | BE-05, BE-08 | Resolvido no BE-08: desconexão na página da conta (refresh recusado) e exclusão da conta apaga sessões e autorizações; revogar armazenamento bloqueia gravações |
| S-11 | Info | Um único `.env.local` para tudo: quando houver produção, um script pode atingir o ambiente errado | Documentado no BE-01 (`.env.example`, `scripts/lib/env.ts`); arquivo e escolha explícita do ambiente quando a produção for autorizada | Aberto (sem produção) |

## Destino da PoC

| O quê | Destino | Quando | Status |
|---|---|---|---|
| Código (apps, contratos, plugin de teste, scripts, função `mcp`, migrations e testes `poc_*`) | Fora da árvore; preservado na tag `poc-g0`. Peças revisadas são reescritas no produto quando o item chegar (consentimento no BE-05, testes de OAuth e isolamento no BE-04/05, backup no BE-09) | BE-01 | Feito |
| Relatório, runbooks e JSON de exemplo | Ficam em `docs/` como evidência, com nota apontando para a tag | BE-01 | Feito |
| Projeto Supabase de teste | **Feito em 16/12/2026** (bloco A do E2/E3). Vira o ambiente de **teste** do produto (só dados sintéticos). Transição: script operacional (não migration) remove os objetos `poc_*`; `migration repair` marca as três versões da PoC como revertidas; o hook do produto (ADR-14) entra antes de o da PoC sair e a config do Auth passa a apontar para ele; Data API passa a expor só `api`; clientes OAuth de teste apagados; senhas de A/B trocadas e sessões revogadas (trocar a senha não derruba o refresh token que o conector do amigo já tem); a função `mcp` da PoC é substituída pela do produto | Primeira mudança remota (BE-03/04) | Feito (16/12/2026) |
| Tela de consentimento e portal na Vercel | Projeto `tcf-poc-web` reaproveitado: serve o `apps/web` do produto desde 16/12/2026 (mesma URL) | BE-05 | Feito |
| Conectores no ChatGPT (conta A e conta do amigo) e pacote de teste no app desktop | Removidos pelo proprietário e pelo amigo (o pacote local: pasta do plugin em `~/.codex/plugins` e a entrada no catálogo de `~/.agents/plugins`) | Depois do BE-05 | Ação do proprietário |
| Backups e ZIPs da PoC em `private/` | Mantidos até existir o backup do produto; depois apagados (os dumps contêm tokens de refresh e hashes de senha dos usuários sintéticos) | BE-09 | Pendente |

A produção nasce sem nada da PoC: nenhuma migration do produto menciona `poc_*`.

## Notas e divergências

- **E-01 — Privilégios padrão no local.** Antes da fundação, o papel `postgres` dava a `anon` e `authenticated`, no `public`, `TRUNCATE`/`REFERENCES`/`TRIGGER`/`MAINTAIN` em tabelas e `UPDATE` em sequências; funções novas herdavam `EXECUTE` para `PUBLIC` pelo padrão global do Postgres. Depois da fundação, os únicos padrões do `postgres` que ainda dão algo a esses papéis são os do schema `storage`, do Supabase, fora dos nossos schemas. O hospedado difere (N-21) e é conferido pelo mesmo guarda na transição.
- **E-02 — A CLI cita o projeto vinculado.** Comandos locais da Supabase CLI escrevem na saída de erro algo como "pass --remote for <nome> (<ref>)". Não copiar saída de terminal para relatórios, issues ou logs sem redigir. O `gen:types` só grava a saída padrão no arquivo; no CI não há projeto vinculado.
- **E-03 — Tipos gerados sem formatação.** A CLI 3.6.0 avisa que o TypeScript gerado não vem formatado. O arquivo fica como a CLI gera (ignorado pelo Biome, `*.generated.ts`), para a conferência do CI ser um diff exato.
- **E-04 — `pnpm exec` tenta instalar.** Com pacotes removidos do workspace, o pnpm 12 roda uma instalação antes de `pnpm exec` (`verifyDepsBeforeRun`) e avisa quando falha; some depois do `pnpm install`.
- **E-05 — Guarda remoto antes da transição.** No projeto de teste, o teste "public sem tabelas" vai falhar enquanto os objetos `poc_*` existirem. É de propósito: o guarda remoto só roda depois da transição.
- **E-07 — Versão do PostgREST copiada do projeto vinculado.** A CLI grava em `supabase/.temp/rest-version` a versão do PostgREST do projeto vinculado (`v17.1`) e tenta usá-la no stack local, mas essa tag não existe nos registros de imagem. Localmente o arquivo foi renomeado (`rest-version.linked`, estado local ignorado pelo Git), e o stack usa a versão padrão da CLI 3.6.0 (PostgREST v16.7), a mesma do CI. Auth (v2.199.0) e Edge Runtime (v1.81.0) são as mesmas do projeto de teste. Rever na transição: comparar o comportamento da Data API hospedada com o local.
- **E-08 — Edge Runtime local monta só os arquivos que existiam na criação do contêiner.** Um módulo novo importado pela função (ex.: `packages/schemas/src/deletion.ts`) dá `BOOT_ERROR` até reiniciar o stack (`supabase stop` e `start`). No CI o stack é novo a cada execução.
- **E-09 — Commit do BE-07 publicado com erro de lint.** O resultado do `check` foi lido por um `grep` encadeado com `&&`, que mascarou o código de saída; o commit `85c0263` subiu com três erros de lint em testes e foi corrigido no `8787165`. Desde então o commit só sai se o `check` terminar com código 0.
- **E-10 — Ciclo de backup no CI (#32).** O passo falhou no CI e passou na máquina local. Causa provável: os scripts chamavam `corepack pnpm`, que no runner pode tentar baixar o pnpm e pedir confirmação. Os scripts passaram a usar o binário local da CLI (`node_modules/.bin/supabase`). No mesmo ajuste, o restore esvazia as tabelas de `app` recriadas pelas migrations antes de carregar os dados (a configuração do BE-10 é gravada por migration e duplicaria). Os logs do Actions exigem login para leitura, então a causa exata não foi confirmada; o resultado do CI seguinte confirma ou não a correção.
- **E-11 — Backup remoto falhava em silêncio no estado da PoC (17/12/2026).** O proprietário rodou `corepack pnpm backup --remote` (passo 0 da transição) e recebeu só "exit code 1". Causa: a consulta de contagens referenciava `app.profiles`, que ainda não existe no projeto de teste; o script descartava a saída da CLI. Também o dump de dados levava só `auth` e `app`, então perderia `public.poc_assessments`. Correção: contagens genéricas (contam as tabelas que existirem; consultas dinâmicas só para tabelas presentes), dump de dados com `auth`, `app` e `public`, e mensagens de falha com o passo e o erro redigido, apagando o diretório incompleto. Conferido: local (backup, restore e pgTAP 212/212 no restaurado), caminho de falha, e o backup remoto em 14 s com integridade e descriptografia ok.
- **E-06 — Escopo do verificador de segredos.** Confere linhas acrescentadas no diff staged e arquivos versionados; não confere mensagens de commit nem arquivos fora do Git. Mensagens de commit continuam na revisão manual.

## Pendências do proprietário

1. ~~**Autorizar a transição do projeto de teste**~~ — autorizada e **feita em 16–17/12/2026** (bloco A do [relatório do E2/E3](e2e3-report.md)). Texto original do pedido: ([runbook](runbooks/transicao-ambiente-de-teste.md)): backup (só leitura), histórico de migrations, migrations do produto, metodologia sintética, Auth e Data API do produto, retirada da PoC, publicação da função `mcp` e do `apps/web`, higiene dos usuários e clientes de teste, verificação remota.
2. **Teste real no ChatGPT** depois da transição: reconectar, aprovar na tela nova com onboarding, salvar, listar, abrir, excluir, voltar horas depois (renovação do token). Login Google real exige cadastrar um testador (e-mail real; decisão sua).
3. **Aprovar** (ou ajustar) a [política de privacidade e retenção 0.1.0](politica-privacidade-rascunho.md), a [estratégia de exclusão](runbooks/exclusao-e-reexclusao.md) e a [revisão de ameaças](threat-model.md). Definir o canal de contato. Revisão jurídica recomendada antes de dados reais.
4. **Backup:** escolher executor (proposta: tarefa diária na sua máquina), destino externo com cópia independente e onde guardar a senha (proposta: gerenciador de senhas).
5. **Limite de 2 projetos Free ativos:** um restore hospedado isolado ou a produção exigem pausar um projeto.
6. ~~**Assinar o G1**~~ — **feito (condicional) em 16/12/2026**; os itens 1 a 4 viram condições antes do beta e de dados reais.
7. Pendência da PoC que segue aberta: nome do produto (marca TCF®). ~~Pacote revisado do Corrector antes do COR-01~~ — **resolvido em 16/12/2026** (decisão 2: `private/corrector-package` é o conteúdo do pacote revisado; o hash dos arquivos é a referência da baseline).

## Decisões do proprietário no E1

- **16/12/2026 — Decisão 1: G1 condicional.** Citação: "Eu, proprietário, aprovo o G1 condicional em 16/12/2026: a fundação do E1 está aceita com base nos testes locais e no CI. Ficam como condições antes do beta e de qualquer dado real: transição do projeto de teste e teste real no ChatGPT; aprovação da política de privacidade e retenção, da estratégia de exclusão e da revisão de ameaças; backup externo agendado. Libero o E2 e o E3 nos limites deste prompt. E4 a E7 continuam proibidos." Consequências: E2 (COR-01 a COR-09) e E3 (TRK-01 a TRK-10) liberados, com os limites da sessão registrados em [docs/e2e3-report.md](e2e3-report.md) (transição e publicação só no projeto de teste; nada de produção, serviço pago, publicação ou submissão do plugin, instalação no ChatGPT do proprietário, mudança de visibilidade ou permissões do GitHub, dados reais nem mudança na configuração do login Google). E4 a E7 seguem proibidos.
- **16/12/2026 — Decisão 2: baseline do Corrector.** Citação: "Confirmo que private/corrector-package (SKILL.md, assessment-methodology.md, plugin.json, openai.yaml) é o conteúdo do pacote revisado tcf-ee-corrector-1.0.0-review.zip. O ZIP não existe mais; o hash dos arquivos passa a ser a referência da baseline. Aceito que o exemplo de prova de EE da FEI não exista (ADR-13): as regras que dependem dele ficam como paráfrase com página e link." Consequências: a pendência do pacote revisado (poc-report, POC-13) está resolvida; o digest do ZIP (`552f17a0…`, ARCHITECTURE §10) deixa de ser verificável e o `SHA256SUMS` dos quatro arquivos, gerado no COR-01, passa a ser a referência; as regras que citavam o exemplo de prova (contagem de palavras, limites por parte da Tâche 3) ficam como paráfrase com página e link oficial, sem o documento.
- **16/12/2026:** plano do BE-01 aprovado como proposto ("pode executar como proposta. commit e push em main"), com as ADR-14 a ADR-19 aceitas, a ADR-19 na opção recomendada (tabelas em `app`, só funções em `api`, consentimento e exclusão de conta só por sessão própria).
