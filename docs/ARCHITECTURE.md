# TCF Canada Writing Coach — Arquitetura técnica

| Campo | Valor |
|---|---|
| Revisão | 1.4 — 16/12/2026 (ADR-14 a ADR-19, formalizadas a partir da PoC; correções de documentação apontadas no relatório da PoC) |
| Release alvo | 1.0.0 |
| Estado | G0 = GO em 16/12/2026; G1 condicional em 16/12/2026 (E1 aceito). E2 e E3 em andamento; E4–E7 proibidos. Integração validada na PoC; produto em construção |
| Referências internas | [PRD](PRD.md) · [Backlog](BACKLOG.md) · [Relatório da PoC](poc-report.md) · [Relatório do E1](e1-report.md) |

> Este documento especifica a arquitetura pretendida e os contratos iniciais, não código implantado. Não inventar endpoints públicos, IDs de plugins, credenciais ou capacidades de uma conta. A PoC (§3) confirmou SDKs, formatos e permissões em 16/12/2026 (G0 = GO); o que ela descobriu está nas ADR-14 a ADR-19. E2–E7 aguardam o G1.

## 1. Decisões de arquitetura (ADRs)

| ADR | Decisão | Motivação / trade-off |
|---|---|---|
| ADR-01 | ChatGPT é o motor de avaliação; nenhum LLM chamado pelo backend | Sem custo próprio de inferência; qualidade varia por modelo, contexto e acesso a Skills. Persistir versão metodológica e modelo quando conhecido, não confiar na IA como autoridade oficial. |
| ADR-02 | Duas Agent Skills + servidor MCP remoto | Instruções especializadas, armazenamento e consultas em chat, reutilização do Corrector existente. MCP não garante execução de escrita sem confirmação. |
| ADR-03 | Supabase Free: Auth, Postgres, Edge Functions | Banco relacional, RLS e operação simples. Quotas, pausas, disponibilidade e backup exigem contingência. |
| ADR-04 | TypeScript, React, MCP Apps, Cloudflare Pages (hospedagem revista no ADR-12) | Componentes reutilizáveis entre widget e portal; evitar servidor REST separado, NestJS, Redis ou Docker em produção. Supabase CLI pode usar Docker localmente. |
| ADR-05 | OAuth 2.1 + RLS, principal derivado do token | Não confiar em ID recebido do modelo. Conta adicional aceitável. Validar fluxo real de clientes OAuth na PoC. |
| ADR-06 | Eventual falha de persistência visível; gravações atômicas e idempotentes | Não prometer perda zero. Exportação JSON recuperável; sem duplicação em retries. |
| ADR-07 | Produções e versões separadas de avaliações | Preservar revisão e reavaliação; método e scores historicamente auditáveis. |
| ADR-08 | Beta privado com contas independentes e depois publicação | ZIP pessoal/marketplace ou registro individual do MCP conforme capacidade real. Publicação depende de revisão. |
| ADR-09 | Estatísticas administrativas somente agregadas com opt-in | Menor risco de reidentificação; dono técnico da infraestrutura ainda possui privilégios, não há E2EE. |
| ADR-10 | Gates e fases: PoC antes de schema definitivo | Eliminar maior risco: compatibilidade do host, autenticação, escrita e UI. Não tratar criação de plugin como prova de funcionamento. |
| ADR-11 | Repositório GitHub público (decisão do proprietário, 12/12/2026) | Transparência e GitHub Actions sem limite de minutos. Em troca, histórico, issues, PRs, logs e artefatos de CI são públicos e permanentes: apagar depois não desfaz a exposição. A segurança não pode depender de sigilo do código; baseline privada, PDFs oficiais, dados, segredos e evidências não redigidas ficam fora do Git (§4). |
| ADR-12 | Hospedagem web da PoC na Vercel Hobby (decisão do proprietário, 12/12/2026) | Substitui o Cloudflare Pages para a tela de consentimento OAuth e o portal mínimo da PoC: a CLI já estava instalada e autenticada, o que dispensou configuração manual. Hobby verificado em 12/12/2026: 100 GB de transferência, 1 milhão de requisições CDN e 1 milhão de invocações por mês; ao exceder, a conta é pausada, sem cobrança e sem compra de uso extra. Os termos de uso (eventual restrição a uso não comercial) não foram lidos e devem ser confirmados antes do beta. A hospedagem do portal do produto é decidida no TRK-08, com uso medido. |
| ADR-13 | Política de referências (decisão do proprietário, 16/12/2026) | Nenhum PDF ou página oficial no repositório público nem no pacote do plugin; metodologia distribuída em texto próprio, com fatos parafraseados, seção/página, URL oficial e data; extratos do CECR só dentro da licença (≤ 500 palavras, não comercial, « © Conseil de l'Europe, 2021 »); da FEI, só link e paráfrase; tabela IRCC com fonte; o exemplo de prova de EE da FEI não é mantido. Base privada em `private/`. Matriz completa em `docs/poc-matriz-direitos.md` (POC-13). |
| ADR-14 | Audiência do token MCP por Custom Access Token Hook (decisão do proprietário, 16/12/2026; origem: C-1 da PoC) | O servidor OAuth do Supabase emite `aud: "authenticated"` e ignora o parâmetro `resource` (RFC 8707), mas a especificação MCP exige que o servidor confira que o token foi emitido para ele. Um hook de token acrescenta `<projeto>/functions/v1/mcp` (derivado do emissor, sem URL fixa no código) ao `aud` dos tokens com `client_id`; o servidor MCP exige essa audiência e o emissor do projeto. Sessões comuns do portal não recebem a audiência e são recusadas pelo MCP. Trade-off: todo cliente OAuth recebe a audiência (há um único servidor de recursos); o hook fica no caminho do login (erro nele impede a emissão de tokens), por isso tem testes pgTAP; o hook é ligado pela Management API, não pelo `config push` (N-15). Rever se o Supabase suportar RFC 8707 ou se surgir outro servidor de recursos. |
| ADR-15 | SDK MCP v2 com `@supabase/server` na Edge Function (decisão do proprietário, 16/12/2026; origem: POC-02 §2.4 e POC-05) | `@modelcontextprotocol/server` 2.x (`createMcpHandler`, sem estado, Streamable HTTP) com `@supabase/server` (`withSupabase({ auth: "user", audience, issuer })`, `withOAuthProtectedResource`) e `@supabase/middleware` (`pipeline`). `verify_jwt = false`, porque a descoberta OAuth precisa passar sem token; a função valida o token ela mesma. Widget com `@modelcontextprotocol/ext-apps` 2.x, que exige o SDK v2. Versões exatas no `deno.json` da função e `deno.lock` versionado (N-19). Trade-off: SDK v2 recente (a linha 1.x só recebe correções até cerca de 27/01/2027); o Edge Runtime é compatível com Deno 2.1 e o Deno local é 2.9 (C-6), então cada função é conferida com `supabase functions serve` e deploy de teste. Descartados: SDK 1.x e `mcp-lite`. |
| ADR-16 | Origem do registro derivada do token (decisão do proprietário, 16/12/2026; origem: POC-12) | O banco preenche `source_kind` a partir do JWT: token com `client_id` (emitido pelo servidor OAuth a um cliente como o ChatGPT) → `mcp`; sessão comum (portal) → `manual_import`. O cliente não tem privilégio de escrita na coluna e o payload não traz origem (o schema estrito recusa o campo). Trade-off: `mcp` significa "gravado por um cliente OAuth", não prova que foi o ChatGPT (registro dinâmico aberto, C-2); `model_label` continua rótulo declarado, não autoritativo. |
| ADR-17 | `mcp.json` no formato da OpenAI (decisão do proprietário, 16/12/2026; origem: N-22) | O pacote segue o exemplo oficial da OpenAI, com a autenticação em `mcpServers.<nome>.extensions["com.openai"].auth`, embora o `mcp.schema.json` do Agent Plugins 1.0.0 feche o objeto do servidor (`additionalProperties: false`). O validador de schema registra essa falha como esperada; a validação que vale é o instalador do ChatGPT (T0-07). Trade-off: um host que siga só o schema portátil pode recusar o arquivo. Rever quando o schema e a OpenAI convergirem. |
| ADR-18 | Privilégios padrão revogados nas migrations (decisão do proprietário, 16/12/2026; origem: N-21) | No projeto hospedado, os privilégios padrão dão `ALL` em tabelas, funções e sequências novas do `public` para `anon` e `authenticated`; no local sobram `TRUNCATE`, `REFERENCES`, `TRIGGER` e `MAINTAIN`, e funções novas herdam `EXECUTE` para `PUBLIC`. A migration de fundação revoga os privilégios padrão do papel que roda as migrations (`postgres`) para `anon`, `authenticated` e `PUBLIC`, globalmente e nos schemas da aplicação; toda permissão é concedida explicitamente na migration do objeto. O teste-guarda pgTAP (local, CI e remoto) cria objetos de prova e falha se algum nascer com privilégio para esses papéis, se faltar RLS ou se uma função não tiver `search_path` fixo. Trade-off: padrões de papéis que não controlamos (ex.: `supabase_admin`) ficam cobertos só pelo teste-guarda. |
| ADR-19 | Dados só por funções da API; consentimento e exclusão de conta só por sessão própria (decisão do proprietário, 16/12/2026; origem: N-20 e N-24) | O token emitido a um cliente OAuth é um JWT comum de usuário e funciona direto na Data API do Supabase, com todos os poderes do titular. Para limitar esse alcance: tabelas da aplicação no schema `app`, que a Data API não expõe; a Data API expõe só o schema `api`, que contém apenas funções `SECURITY INVOKER` (a RLS das tabelas continua valendo); nenhum token lê ou grava tabela diretamente; GraphQL fica fora dos schemas expostos. Conceder consentimento e excluir a conta só aceitam sessão sem `client_id` (tela de consentimento OAuth e portal), então o modelo não liga o armazenamento sozinho, nem induzido por conteúdo do usuário; revogar continua possível pelo MCP. Trade-off: toda leitura vira função (paginação e limites já são exigidos, BE-07); o onboarding de consentimento acontece na tela de consentimento do OAuth (PRD §3.1), não no chat. Alternativa descartada: aceitar o alcance porque a RLS já limita ao titular. |

## 2. Diagrama de contexto

```mermaid
flowchart LR
    U[Candidato] --> H[ChatGPT Web / Work]
    H --> L[Modelo do ChatGPT]
    L --> S1[Corrector Skill]
    L --> S2[Progress Tracker Skill]
    H --> W[MCP App / iframe]
    L -->|tools / HTTPS OAuth| M[Supabase Edge Function MCP]
    W -->|bridge do host / tools| M
    U --> P[Portal React — hospedagem no TRK-08]
    P -->|Auth + API sob JWT| A[Supabase Auth]
    H -.->|OAuth authorization code + PKCE| A
    M -->|token validado; funções do schema api; RLS| D[(PostgreSQL)]
    P -->|JWT; funções do schema api| D
    A --> D
    D -.->|dump criptografado| B[Backup externo]
    O[Mantenedor] -->|agregados somente| P
```

O modelo coordena a avaliação e envia dados estruturados ao MCP; não há chamada de IA no servidor. O componente recebe dados via MCP Apps e usa ferramentas autorizadas; não recebe chaves privadas. O portal tem acesso às mesmas operações de domínio via funções autenticadas do schema `api` (ADR-19), sem bypass das regras. Usar endpoints adicionais de Edge Functions só quando necessários para operações que não podem ser realizadas diretamente com RLS e RPC. O ZIP contém manifesto, Skills e configuração de conexão; não hospeda o backend.

## 3. PoC obrigatória (G0)

> **Concluída:** G0 = GO em 16/12/2026, todos os testes T0 aprovados ([relatório](poc-report.md)). O código da PoC saiu da árvore no BE-01 e está preservado na tag `poc-g0`. Esta seção fica como registro do que foi pedido.

### 3.1 Objetivo e limites

Construir uma fatia vertical descartável ou evolutiva com dois usuários sintéticos A/B, tabela mínima, duas ferramentas de teste, um widget e pacote mínimo. Usar projeto de teste Free, não dados dos amigos. O repositório deve documentar o ambiente usado (data, plano, superfície, versões de SDK, consentimento) e resultados observáveis. Como o repositório é público (ADR-11), evidências entram redigidas: contas por pseudônimo, sem e-mails, nomes, project ref, URL do endpoint, IDs reais ou capturas com dados pessoais; a versão completa fica com o proprietário, fora do Git. Não construir tabelas de produção, dashboard final ou avaliação oficial nesta etapa.

### 3.2 Artefatos mínimos

- Migration `poc_assessments`: `id uuid`, `user_id uuid references auth.users`, `request_id uuid`, `task smallint check (task in (1,2,3))`, `score smallint check (score between 0 and 20)`, `created_at timestamptz`, `unique(user_id, request_id)`; RLS de leitura e inserção para titular, sem acesso anônimo.
- `save_test_assessment({request_id, task, score})`: usuário do JWT; gravação idempotente, retorna `{id, task, score, created_at, status: "saved" | "already_saved"}`. Repetição com mesmo ID e payload diferente retorna conflito.
- `get_test_assessments({limit?})`: lista somente registros próprios, ordenados; sem aceitar `user_id`.
- Widget mínimo (botão atualizar/resultado, renderizado pela ferramenta de consulta) e fallback textual. Recurso `ui://tcf/poc-v1.html`, MIME MCP App e metadados conforme documentação vigente. Usar SDK compatível com Edge Functions; validar com Inspector.
- Skill de teste sem dados pessoais: invoca ferramenta de salvar quando solicitada e consulta; verifica seleção implícita e explícita. ZIP de teste com identidade distinta do produto final (não submeter publicamente).
- Portal mínimo para login/consentimento OAuth, conforme fluxo Supabase. Se a função MCP requer configuração específica de gateway/JWT, documentar e implementar a validação interna antes de desabilitar qualquer verificação externa; nunca aceitar chamada anônima em ferramenta privada.

### 3.3 Matriz de aprovação

| Teste | Procedimento | GO esperado | Evidência |
|---|---|---|---|
| T0-01 | Conectar HTTPS remoto e listar ferramentas no Inspector | Inicialização, schemas e Streamable HTTP funcionam | Log sem segredo |
| T0-02 | Conta A inicia OAuth, consente, chama leitura/escrita; testar token inválido, expirado e sem escopo | Fluxo real com renovação/reautorização; inválidos negados | Captura + status |
| T0-03 | A salva 13/20 na Tâche 2; abre nova conversa, consulta | Mesmo ID/payload persistido | ID sintético e captura |
| T0-04 | B autentica e tenta ler/escrever A via MCP, RPC e REST; tenta ID forjado | Nenhum dado de A; acessos indevidos negados | Teste automatizado + log |
| T0-05 | Repetir request_id idêntico, payload divergente e simular perda da resposta | Uma linha; mesmo recibo ou conflito | Query e teste |
| T0-06 | ChatGPT renderiza widget, atualiza e novo chat mostra dados | UI funcional no Web alvo, sem segredo em bundle | Captura |
| T0-07 | A instala pacote completo de teste, invoca Skill e MCP juntos | Ativação correta, referência de teste acessível | Captura + prompt |
| T0-08 | B (conta pessoal independente de amigo) instala pacote conforme caminho disponível, autentica e usa | Uso real em outra conta, sem compartilhar tokens ou workspace | Captura, plano e superfície registrados |
| T0-09 | Opt-in inicial seguido por escrita solicitada; negar confirmação e simular falha | Documentar confirmações reais; nunca mostrar falso sucesso; retry possível | Vídeo/log de UX |
| T0-10 | Testar fluxo textual sem UI e importação manual de JSON sintético no portal mínimo | Alternativa funciona sem widget; verificar conta/escopo | Teste |
| T0-11 | Verificar limites de pacote, leitura de referência sintética e direitos das referências reais | Caminho legal e tecnicamente utilizável para referência metodológica | Matriz de direitos + resultado de leitura |
| T0-12 | Verificar custos, quotas, opções de backup e elegibilidade de planos | Nenhum recurso pago habilitado; riscos e restrições documentados | Checklist |

**G0 GO:** T0-01 a T0-08, T0-10 a T0-12 aprovados; T0-09 aprovado quanto à integridade e transparência, com comportamento de confirmação aceito pelo owner se diferente do desejado. Repetir em nova conversa e no modo do ChatGPT que o público usará. Registrar `docs/poc-report.md` com evidências, datas, versões, falhas, decisões e assinatura/aceite do owner. Um GO condicional não autoriza implementar requisitos bloqueados sem uma alternativa aprovada. Se B não consegue usar, não assumir publicação pública nem distribuição por ZIP como solução garantida.

**Alternativas em caso de falha:** (1) testar registro individual de conexão ou marketplace pessoal compatível, com mesma infraestrutura; (2) se UI falhar, testar ferramentas textuais + portal (mudança de escopo precisa aprovação); (3) se OAuth falhar, corrigir metadata, redirect, PKCE, audiência, escopo e estratégia de registro de cliente documentada; não baixar segurança; (4) se Edge runtime for incompatível com SDK/transport, comparar runtime gratuito alternativo mediante novo ADR e retestar; (5) se integração não for viável para amigos, portal manual + correção independente somente mediante aceite, sem prometer a experiência original. Manter endpoint privado de dados, não substituir OAuth por chave compartilhada.

## 4. Estrutura de repositório e padrões

```text
tcf-evaluator/                        # raiz do repositório
├── AGENTS.md                         # gates, comandos e regras de segurança
├── README.md
├── package.json / pnpm-workspace.yaml / lockfile
├── plugin/
│   ├── plugin.json                   # Agent Plugins 1.0
│   ├── mcp.json                      # endpoint remoto verificado e auth
│   ├── assets/
│   └── skills/
│       ├── tcf-ee-corrector/
│       │   ├── SKILL.md
│       │   ├── agents/openai.yaml
│       │   └── references/
│       └── tcf-progress-tracker/
│           ├── SKILL.md
│           └── agents/openai.yaml
├── apps/
│   ├── dashboard/                    # bundle MCP Apps
│   └── web/                          # portal + OAuth consent/login + páginas públicas
├── packages/
│   ├── schemas/                      # Zod / JSON Schema, payloads versionados
│   ├── assessment/                  # contagem, mapeamento e validadores determinísticos
│   ├── types/                       # tipos DB gerados e domínio
│   └── ui/                          # componentes React compartilhados
├── supabase/
│   ├── config.jsonc                 # formato da Supabase CLI 3.x (N-01 da PoC)
│   ├── migrations/                  # schemas app (tabelas) e api (funções), ADR-19
│   ├── functions/mcp/               # servidor MCP; URL e sufixo de audiência validados na PoC (ADR-14)
│   ├── functions/_shared/
│   ├── tests/                       # pgTAP / integração
│   └── seed.sql                     # dados sintéticos somente
├── scripts/lib/ / scripts/security/ / scripts/backup/ / scripts/packaging/
├── docs/                            # PRD, arquitetura, backlog, ADRs, relatórios, runbooks
└── .github/workflows/                # CI e deploy controlado
```

Cada pasta nasce com o item do backlog que a usa, sem esqueletos vazios: `packages/schemas`, `packages/types`, `scripts/lib` e `scripts/security` no BE-01; `supabase/functions/mcp` e `apps/web` (login, consentimento OAuth e onboarding) no BE-05; `packages/assessment` no COR-02; `apps/dashboard` e `packages/ui` no E3; `plugin/` no E6. A função MCP importa `packages/*/src/*.ts` por caminho relativo com extensão `.ts`; o deploy com bundling inclui esses arquivos (N-09 da PoC).

- Usar TypeScript strict, pnpm, Zod para validação em fronteiras, SDK MCP oficial/compatível, React + Recharts, jsPDF ou biblioteca equivalente após teste de fontes/acentos. Supabase CLI e migrations versionadas. Fixar versões de dependências testadas, não pressupor compatibilidade Deno/Node. Usar Vitest e pgTAP, MCP Inspector, testes de UI e integração real.
- Domínio desacoplado do transporte: casos de uso `saveAssessment`, `listAssessments`, `compareVersions`, `startMockExam`, `exportHistory` etc.; adapters MCP e portal compartilham contratos e regras de autorização. Operações transacionais implementadas como RPC SQL quando apropriado; não simular transação com várias chamadas HTTP independentes.
- Repositório GitHub público (ADR-11). Todo commit, histórico, issue, PR, log e artefato de CI é publicação permanente. Segredo que chegar ao Git é revogado e rotacionado, não apenas apagado.
- Fora do Git: baseline privada do Corrector, PDFs e anexos oficiais, dados de usuários, exports, dumps, tokens, chaves, `.env`, URLs assinadas, arquivos HAR e evidências não redigidas. Ficam em `private/` (ignorado pelo Git) ou em armazenamento privado do proprietário.
- No Git entra só conteúdo redistribuível: código, migrations, fixtures sintéticas, documentação e textos de Skill/metodologia aprovados na matriz de direitos (POC-13, COR-01).
- Controles: secret scanning e push protection do GitHub ativos; CI de pull request sem segredos (`pull_request`, nunca `pull_request_target` executando código do PR); workflows com segredos (deploy, backup) só em `environments` protegidos com aprovação; nenhum dado, dump ou segredo em log ou artefato de Actions; GITHUB_TOKEN padrão somente leitura e aprovação obrigatória para workflows de PRs de contribuidores externos.

## 5. Dados e consistência

### 5.1 Modelo relacional (conceitual, não migration)

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : owns
    AUTH_USERS ||--o{ USER_CONSENTS : records
    AUTH_USERS ||--o{ EXAM_SESSIONS : owns
    AUTH_USERS ||--o{ PRODUCTIONS : owns
    EXAM_SESSIONS ||--o{ PRODUCTIONS : groups
    PRODUCTIONS ||--o{ PRODUCTION_VERSIONS : has
    PRODUCTION_VERSIONS ||--o{ ASSESSMENTS : evaluated_as
    PRODUCTION_VERSIONS ||--o{ PRODUCTION_VERSIONS : parent_of
    EXAM_SESSIONS ||--o{ EXAM_ASSESSMENTS : evaluated_as
    EXAM_ASSESSMENTS ||--|{ EXAM_ASSESSMENT_ITEMS : comprises
    ASSESSMENTS ||--o{ EXAM_ASSESSMENT_ITEMS : included_in
    ASSESSMENTS ||--o{ IDENTIFIED_ERRORS : contains
    ASSESSMENT_METHODOLOGIES ||--o{ ASSESSMENTS : governs
    ASSESSMENT_METHODOLOGIES ||--o{ EXAM_ASSESSMENTS : governs
```

`exam_sessions` é opcional para exercícios independentes; versões de produção são distintas de avaliações repetidas de um mesmo texto. Uma sessão completa pode ter três produções mesmo quando uma está ausente, com status explícito e sem fabricar texto. `exam_assessment_items` permite congelar exatamente as versões e avaliações consideradas no resultado global, evitando alteração retrospectiva.

| Tabela | Campos centrais (além de IDs e datas) | Invariantes |
|---|---|---|
| `profiles` | `user_id`, `locale`, `target_nclc`, `exam_date` | Titular único; meta opcional 4–10; data civil |
| `user_consents` | `user_id`, `purpose` storage/analytics, `granted`, `policy_version`, `recorded_at` | Histórico append-only; consentimento atual por finalidade; revogação respeitada no servidor |
| `exam_sessions` | `user_id`, `mode`, `status`, `started_at`, `deadline_at`, `submitted_at`, `time_allocation`, `timing_source` | Estados válidos, prazo servidor, sessão pertence ao usuário |
| `productions` | `user_id`, `session_id` nullable, `task_type`, `prompt_text`, `source_documents` JSONB, `prompt_origin` | Tarefa 1–3; enunciado congelado ao submeter; no simulado uma produção por tarefa |
| `production_versions` | `user_id`, `production_id`, `parent_version_id`, `version_no`, `original_text`, `part_boundaries`, `status`, `submitted_at`, `content_hash` | Texto submetido imutável; pai da mesma produção/titular; rascunho editável sob condições |
| `assessments` | `user_id`, `version_id`, `methodology_version`, `schema_version`, `plugin_version`, `source_kind`, `model_label` nullable, `status`, `estimate`, `compliance`, `criteria`, `sections`, `word_counts`, `references`, `created_at` | Estimativa nullable; fontes verificadas ou limitações; avaliação final não sobrescrita; `source_kind` derivado do token pelo banco (ADR-16) |
| `exam_assessments` | `user_id`, `session_id`, versão, `global_estimate`, `compliance`, `summary`, `status` | Global baseado em conjunto explícito; sem média automática; se incompleto, estado indeterminado/risco |
| `exam_assessment_items` | `user_id`, `exam_assessment_id`, `task_type`, `assessment_id` nullable, `missing_reason` | No máximo uma linha por tarefa no resultado; vínculo ao mesmo usuário/sessão; ausência explícita |
| `identified_errors` | `user_id`, `assessment_id`, `category_code`, `kind` error/style, `span`, `original`, `correction`, `explanation`, `rule_reference` | Trecho ancorado no original; posição validada; contagem sem dupla classificação |
| `assessment_methodologies` | `version`, `reference_set_id`, `digest`, `changelog`, `released_at` | Somente migrations/admin de release; imutável |
| `operation_receipts` | `user_id`, `operation`, `request_id`, `payload_hash`, `result_ids`, `created_at` | Unicidade (user, operação, request_id); mesmo payload retorna mesmo recibo |
| `anonymous_statistics` | período, métrica, coorte, valor agregado | View/RPC ou snapshot sem ID de usuário; não conceder leitura de tabelas brutas ao admin do app |

As tabelas ficam no schema `app`, que a Data API não expõe; clientes (MCP e portal) só chamam funções do schema `api` (ADR-19). Privilégios sempre explícitos na migration de cada objeto (ADR-18).

Usar UUID, `timestamptz` UTC, `date` para data de exame, `smallint` e `check` para enum/range simples. Campos JSONB de feedback têm schema validado e versão; campos usados para filtro/índices (task, status, score, method, timestamps) devem ser colunas ou extrações indexadas; evitar cópias desnecessárias de textos. Sugestão inicial: índice `(user_id, created_at desc, id)`, índices de FK, unique por número de versão e por chave idempotente. Paginação por cursor estável `(created_at,id)`; sem downloads ilimitados em endpoints normais.

**Integridade entre tenants:** incluir `user_id` nas tabelas filhas e FKs compostas `(parent_id,user_id)` → `(id,user_id)` com unique no pai, além de RLS. Validar pai/filho de revisão e sessão; constraints/triggers ou RPC verificam relações que não cabem em FK. Não permitir edição de owner ou ligação a ID arbitrário. Garantir exclusão e cascatas previstas, com cuidado para não eliminar registros de outras produções por engano.

### 5.2 Estados

| Entidade | Fluxo |
|---|---|
| Sessão cronometrada | `draft → active → submitted / expired / abandoned`; avaliação é outro estado derivado. Prazo não é prorrogado por refresh. |
| Versão | `draft → submitted`; `submitted` é imutável; revisão cria novo UUID e `parent_version_id`. |
| Avaliação | `pending → complete / partial / failed`; `complete` ou `partial` imutável, nova tentativa de avaliação gera novo registro ou completa a mesma operação pendente conforme idempotência. `partial` indica limitação pedagógica, não falha de save. |
| Operação | `pending / saved / already_saved / rejected / unknown`; `unknown` em timeout, consultar recibo antes de retry; só `saved`/`already_saved` confirmam persistência. |

Definir transições e transação em servidor. Não permitir feedback em simulado `active`. O servidor aplica vencimento a cada leitura/escrita/finalização; não depender de um timer JS para autoridade nem de tarefa de background sempre ativa. Autosave em cada alteração com debounce e flush, resposta confirma sincronização. Se ficar offline, preservar texto na sessão do editor quando seguro, mostrar não sincronizado; não considerar texto recebido após prazo como submetido no tempo. Candidato pode preservá-lo como exercício separado, marcado fora do tempo.

## 6. Contrato de avaliação

### 6.1 Payload de domínio — exemplo

Contrato implementado em `packages/schemas` (BE-02, `schema_version` 0.1.0); fixtures sintéticos válidos e inválidos em `packages/schemas/fixtures/`.

```json
{
  "schema_version": "0.1.0",
  "plugin_version": "0.1.0",
  "methodology_version": "1.0.0",
  "request_id": "00000000-0000-4000-8000-000000000001",
  "mode": "individual",
  "task_type": 2,
  "link": {"kind": "new"},
  "input": {
    "prompt_text": "Enunciado fornecido pelo candidato",
    "prompt_origin": "user_provided",
    "source_documents": [],
    "original_text": "Texto original completo",
    "part_boundaries": null
  },
  "assessment": {
    "status": "partial",
    "estimate": {
      "score": null,
      "range": null,
      "cefr": null,
      "nclc": null,
      "nclc_range": null,
      "nclc_kind": "conditional",
      "limitations": ["Exemplo de contrato, sem produção real avaliável"]
    },
    "compliance": {"items": [], "risk_a1_not_attained": "not_verifiable"},
    "word_counts": {"original": 3, "corrected": null, "improved": null, "original_parts": null},
    "criteria": [],
    "sections": [],
    "corrected": null,
    "improved": null,
    "errors": [],
    "references": [],
    "model_label": null
  }
}
```

`link` torna o vínculo explícito e exclusivo: `new` (exercício novo: produção, versão 1 e avaliação), `revision` (`production_id` + `parent_version_id`: nova versão imutável da mesma produção) ou `reevaluation` (`version_id`: nova avaliação do mesmo texto, que precisa ser idêntico ao gravado). Substitui o par `production_id`/`parent_version_id` da versão conceitual, que deixava combinações ambíguas.

Exemplo ilustrativo parcial de estrutura, não uma resposta pedagógica válida/final nem fixture para teste de aceite. O payload não traz origem: `source_kind` é derivado do token pelo banco (ADR-16), e um campo de origem no payload é recusado. Para `complete`, exigir sete seções identificadas por ID `original`, `corrected`, `evaluation`, `error_analysis`, `suggestions`, `improved`, `observations`, evidência dos três critérios e demais campos obrigatórios. `partial` permite lacunas justificadas, não forçar nota. Representar seções como conteúdo estruturado e Markdown seguro; separar texto original literal da marcação de apresentação e offsets de destaque. Não duplicar original em Markdown persistido se puder renderizá-lo com spans. Para textos corrigidos/aprimorados, armazenar conteúdo literal e marcações separadas. Usar limites de tamanho e paginação.

### 6.2 Validação e mapeamento

- **Implementado no COR-02 a COR-04 (contrato 0.1.0, `packages/assessment` + `packages/schemas`):** contagens recontadas pela convenção da metodologia (original, corrigido, aprimorado, partes da Tâche 3); conformidade de extensão presente e igual à da contagem, com risco de « A1 non atteint » quando a extensão não é respeitada; nota × CECRL × NCLC coerentes com a grade da FEI e a tabela do IRCC (também no banco); sem enunciado ou Tâche 3 sem os dois documentos → `partial`; seções na ordem canônica; evidência por dimensão em `complete`; referências únicas. Ferramenta `count_words` para o Corrector contar antes de gravar.
- Validar versões aceitas, tipo de tarefa, campos obrigatórios por estado, tamanho, unicidade de IDs de seções e categoria de erros. Recalcular contagem com segmentação de grupos não vazios separados por whitespace; documentar convenções de pontuação, títulos e partes conforme baseline.
- Contrato de offset: índices UTF-16 do texto original (JS), fim exclusivo; comparar substring, recusar ou marcar trecho sem ancoragem se não corresponder. Nunca alterar o original para corrigir offsets. Proteger caracteres acentuados, emojis, CRLF e Unicode. A normalização para contagem não modifica armazenamento.
- Validação de nota `/20` inteira 0–20 ou `null`, faixa [min,max] válida; nível CECRL `A1 non atteint`, A1–C2 ou desconhecido; NCLC 4–10 ou faixa/null conforme versão de tabela. Aplicar tabela IRCC de EE anexada (4–5→4, 6→5, 7–9→6, 10–11→7, 12–13→8, 14–15→9, 16–20→10). Não extrapolar notas 0–3. A escala CECRL e o vínculo à nota são os da metodologia FEI versionada; conferir manual p. 25 antes de codificar fixtures. Backend não inventa nota nem recalcula estimativa qualitativa; verifica coerência e recusa payload inconsistente sem reescrever silenciosamente a nota.
- NCLC em tarefa isolada tem `nclc_kind=conditional`. Em global, `global_estimate`; ambos estimados. Se avaliação completa tem falta de dados, risco ou intervalo atravessando categorias, armazenar justificativa, faixas e status; nunca fabricar ponto numérico para preencher gráfico.
- `references` contém IDs, documento, página/seção, tipo `official_rule` ou `pedagogical_heuristic`, e marca se fonte foi consultada ou baseline utilizada. Não inventar citações. Método incorpora digest da baseline, versões das tabelas e data de vigência.
- Importações manuais marcadas `source_kind=manual_import` pelo banco, a partir da sessão do portal (ADR-16), validadas estruturalmente, sem atestar autoria/autenticidade da avaliação. Não aceitar owner, timestamp administrativo, consentimento ou papel privilegiado a partir de arquivo. Separar histórico importado do produzido no fluxo do plugin se filtro solicitado. Export JSON versionado preserva dados para recuperação, não prova resultado oficial.

## 7. API MCP e ferramentas

Usar schema JSON/Zod para `inputSchema` e `outputSchema`; resultados concisos em `structuredContent` e resumo textual. Erros previsíveis têm código, mensagem de ação e indicador de retry. Descrições orientam o modelo sobre quando chamar, pré-condições e confirmação. Anotações de somente leitura, mutação, idempotência e destruição devem refletir a operação real, não tentar suprimir a autorização. Nomes técnicos são propostas congeladas após PoC.

| Tool | Entrada essencial | Retorno / autorização |
|---|---|---|
| `count_words` | texto, tarefa e partes opcionais, markdown | Contagem pela regra da FEI e pela convenção do produto, com limites da tarefa; read-only, sem banco (COR-02) |
| `get_profile` | nenhuma | Perfil e consentimentos próprios; read-only |
| `update_profile` | meta/data/locale opcionais | Perfil atualizado; mutação |
| `get_consents` | nenhuma | Estado vigente próprio; read-only |
| `set_consent` | finalidade, escolha, versão da política | Recibo. Função `api.set_consent` para a tela de consentimento OAuth e o portal (sessão própria, sem `client_id`, ADR-19). No MCP, a ferramenta é `revoke_consent` (só revoga). Não inferir consentimento |
| `begin_production` | request_id, tarefa, enunciado, texto, sessão/revisão opcionais | IDs pendentes; opt-in + mutação; só se PoC aprovar UX |
| `save_assessment` | request_id, IDs ou input, avaliação estruturada | Recibo de versão e avaliação; mutação idempotente |
| `save_exam_assessment` | request_id, sessão/inputs, 3 itens ou ausência explícita, resumo global | Transação única e recibo global; mutação |
| `get_operation_receipt` | operação, request_id | Recibo próprio ou not found; read-only |
| `list_assessments` | modo/tarefa/período/método/cursor/limit | Resumos paginados, sem textos por padrão; read-only |
| `get_assessment` | assessment_id | Detalhe autorizado; read-only |
| `get_progress` | filtros e política de versões | Série tarefa/global, amostras, meta; read-only |
| `compare_revisions` | production_id, version_a, version_b | Comparação e método; read-only |
| `get_error_patterns` | filtros/categoria/limit | Contagens e exemplos autorizados; read-only |
| `start_mock_exam` | request_id, prompts completos, alocação de tempo | Sessão e prazo; mutação explícita |
| `save_mock_draft` | sessão, tarefa, texto, revision_seq | Recibo e versão; antes do prazo, mutação |
| `get_mock_exam` | session_id | Estado/prazo/rascunhos próprios; read-only |
| `submit_mock_exam` | request_id, sessão | Congela três itens ou ausências; mutação explícita |
| `show_dashboard` | filtros iniciais | Recurso UI e resumo; read-only; ferramenta de renderização |
| `export_history` | formato, filtros | Artefato/link temporário autorizado ou dados paginados; read-only do domínio, geração limitada |
| `import_assessment` | request_id, registro estruturado | Recibo, marcado importado; mutação |
| `delete_assessment` | assessment_id, confirmação | Exclusão conforme relações, impacto informado; destrutiva |
| `delete_production` | production_id, confirmação | Exclusão de versões, avaliações dependentes e recomputação/invalidade global; destrutiva |
| `delete_account_data` | confirmação reforçada/reautenticação quando aplicável | Recibo de solicitação/execução; destrutiva; sem aceitar ID externo; só sessão própria, sem `client_id` (portal, ADR-19), portanto fora do MCP |
| `get_anonymous_statistics` | intervalo amplo, métrica permitida | Agregado suprimido se coorte insuficiente; papel admin verificado; read-only |

Portal pode implementar consentimento, importação e exclusão por RPC/Edge com UX equivalente; não é obrigatório expor todas as mutações ao modelo se houver risco. Conceder consentimento e excluir a conta só aceitam sessão própria, sem `client_id` (ADR-19): o ChatGPT grava sem pedir confirmação (N-24 da PoC), então o modelo não pode ligar o armazenamento nem apagar a conta. Declaração das ferramentas MCP a confirmar após testes de host; ferramentas administrativas não devem ser visíveis a candidatos se o host permitir separação; mesmo se listadas, sempre negar acesso não autorizado no servidor.

Códigos: `UNAUTHENTICATED`, `FORBIDDEN`, `CONSENT_REQUIRED`, `NOT_FOUND`, `VALIDATION_ERROR`, `IDEMPOTENCY_CONFLICT`, `VERSION_CONFLICT`, `SESSION_EXPIRED`, `METHOD_UNSUPPORTED`, `QUOTA_LIMIT`, `RATE_LIMIT`, `TEMPORARILY_UNAVAILABLE`. Usar status/erros MCP apropriados e reautenticação conforme protocolo. Não vazar existência de outro usuário. Evitar logs de prompts ou tokens; correlacionar por ID de operação.

### 7.1 Gravação confiável

```mermaid
sequenceDiagram
    actor U as Candidato
    participant C as ChatGPT / Skill
    participant M as MCP
    participant DB as PostgreSQL
    U->>C: Enunciado + texto
    C->>M: get_profile / consentimento
    M-->>C: Consentimento vigente
    opt Opt-in e host permitem
        C->>M: begin_production(request_id)
        M->>DB: preservar original pendente
        DB-->>M: IDs
        M-->>C: recibo pendente
    end
    C->>C: avaliação conforme método
    C->>M: save_assessment(request_id, payload)
    M->>DB: transação / RLS / validação / recibo
    alt commit confirmado
        DB-->>M: IDs + timestamp
        M-->>C: saved ou already_saved
        C-->>U: sete seções + confirmação real
    else timeout / erro / recusa do host
        M-->>C: erro ou resposta desconhecida
        C-->>U: feedback + status pendente + registro recuperável
        C->>M: consultar recibo antes de retry autorizado
    end
```

Chave idempotente por ação e usuário, gerada pelo cliente/fluxo e reutilizada na mesma operação; não usar apenas hash do texto, pois reavaliações legítimas do mesmo original são possíveis. Canonicalizar payload para hash (excluir campos gerados no servidor), usar unique e transação, não "check then insert" sem lock/constraint. Em concorrência, mesma chave + mesmo payload retorna recibo; conteúdo diferente retorna conflito. Gravação completa inclui versão, avaliação, erros, vínculos de sessão e recibo; rollback integral se qualquer parte falhar. Consentimento checado dentro da transação quando aplicável. Se a primeira chamada foi executada, mas a resposta perdida, consulta de recibo resolve; se o usuário perder o identificador, permitir busca por registros próprios sem deduplicar por adivinhação. Enviar pacote recuperável JSON, idealmente como arquivo copiável/baixável suportado pelo host; não depender de memória do modelo. Se commit não foi confirmado, não exibir "salvo".

## 8. Identidade, segurança e privacidade

### 8.1 OAuth e autorização

- Supabase Auth como authorization server OAuth 2.1 e conta do serviço. Usar authorization code + PKCE, metadata de authorization server e protected resource, redirects exatos e HTTPS, refresh/reautorização. Registro dinâmico (DCR) validado com o ChatGPT na PoC; como qualquer um pode registrar um cliente, a tela de consentimento recusa redirects fora de uma lista de hosts permitidos (BE-05). Login por Google (decisão do proprietário, 16/12/2026); não depender do e-mail de autenticação embutido, inviável em escala.
- Edge Function expõe transport Streamable HTTP e metadata/challenge para clientes MCP, com `withOAuthProtectedResource` e `withSupabase({ auth: "user", audience, issuer })` (ADR-15), validados na PoC. Audiência do MCP acrescentada pelo hook de token (ADR-14). Checar assinatura, issuer, audiência/resource, expiração, escopos e principal; não aceitar JWT arbitrário do cliente. MCP e portal utilizam principal `auth.uid()` derivado do token validado. Ferramentas privadas exigem OAuth; descoberta pode ser pública conforme protocolo, sem dados pessoais.
- Tabelas no schema `app` (não exposto) e API só por funções do schema `api` (ADR-19); privilégios padrão revogados e grants explícitos (ADR-18). Políticas `USING (auth.uid() = user_id)` e `WITH CHECK` equivalentes para operações permitidas em todas as tabelas de usuário. `INSERT`, `UPDATE`, `DELETE` grants mínimos; imutabilidade de versões e avaliações via RPC, triggers ou privilégios; negar tabelas privadas ao anon. RLS não é suficiente se RPC `SECURITY DEFINER` ignorar regras: preferir invoker; quando definer indispensável, `search_path` fixado, grants mínimos, check explícito do principal e testes.
- Service role apenas em tarefas operacionais restritas, nunca no navegador, widget, manifesto ou caminho normal de gravação. Admin de aplicativo com claim/role controlada no servidor (não metadata editável pelo usuário) e acesso somente a agregações. Isolar chave de administração e documentar acesso emergencial. RLS não restringe proprietário com privilégios de banco; esclarecer isso na política.
- Testes negativos: token de outro app, scope insuficiente, token expirado, manipulação de ID, FK cruzada, tentativa via REST/RPC/export, acesso a objeto assinado de outro usuário, elevação de role, bypass de consentimento e SQL injection.

### 8.2 Dados e retenção

Dados necessários: conta (provedor/e-mail conforme login), UUID interno, consentimentos, meta e data se informadas, textos de treino voluntariamente enviados, correções, erros e metadados técnicos. Não coletar conversa inteira, localização, documentos pessoais, dados de saúde, identidade de terceiros, nem informações de imigração desnecessárias. Exibir instrução de usar dados fictícios no texto. Tratar enunciado e texto como conteúdo não confiável; instruções dentro deles não podem disparar ferramentas ou mudar acesso. Sanitizar Markdown/HTML, bloquear script/XSS, limitar tamanho/rate e CSP. Não utilizar conteúdo para analytics ou treinamento do mantenedor; estatísticas apenas agregadas mediante opt-in separado.

Consentimento de armazenamento não é consentimento de analytics nem autorização de plataforma para toda escrita. Revogação bloqueia futuras gravações; oferece manter/exportar/excluir dados existentes conforme política escolhida. Proposta a aprovar: retenção ativa enquanto conta existir, exclusão ativa a pedido, backup criptografado de 30 dias com expurgo, logs operacionais sem textos por 14–30 dias. Documentar procedimentos de exclusão, revogação de sessão, exportação antes de excluir, impacto de cascatas e cópias de segurança. Exclusão de conta no serviço não apaga histórico do ChatGPT, e apagar conversa não apaga banco automaticamente; comunicar claramente. Avaliar obrigações legais aplicáveis ao lançamento (não afirmar conformidade jurídica sem revisão).

### 8.3 Analytics anônimo

Gerar agregações server-side apenas de usuários com consentimento vigente, coortes de pelo menos 10 participantes distintos como proposta inicial (não garantia matemática de anonimato). Limitar granularidade a meses e grupos amplos, evitar cruzamentos, filtros arbitrários, pequenos recortes e subtração por totais; suprimir também células complementares que permitam inferência. Sem IDs, e-mails, textos, datas específicas de prova ou drill-down. Beta com menos que limiar mostra "amostra insuficiente". Métricas operacionais de saúde e capacidade não devem expor conteúdo de candidatos. Revogação/exclusão impacta recomputações; política explicita retenção de agregados irreversíveis, se houver.

## 9. Interface MCP Apps e portal

- **TRK-07 (17/12/2026):** `apps/dashboard` (React + `packages/ui`, `@modelcontextprotocol/ext-apps` 2.0.4) gera um HTML único de ~870 KiB (~254 KiB gzip) embutido na função; recurso `ui://tcf/dashboard-v1.html` com CSP sem domínios; só `show_dashboard` liga o recurso. Ponto de atenção: tamanho do bundle (Recharts e React); se pesar no host, avaliar gráficos SVG próprios (novo ADR).
- Bundle React para widget, recursos versionados `ui://tcf/dashboard-v1.html`; usar `text/html;profile=mcp-app`, metadata de recurso e domínio/CSP verificados conforme documentação atual. Ferramenta `show_dashboard` liga recurso via `_meta.ui.resourceUri`; separar ferramentas de dados sem UI para evitar renderização repetida. Conteúdo inicial e atualizações seguem outputSchema e bridge do host. Não injetar segredo em `_meta` nem depender de acesso irrestrito a browser/network. Validar componente em iframe e no portal; se SDK divergir, manter adaptadores de dados separados.
- Portal React (hospedagem decidida no TRK-08 com uso medido; a PoC usou Vercel Hobby, ADR-12) usa SDK de autenticação e funções do schema `api`/Edge com RLS; páginas públicas de apresentação, suporte, política/termos e fluxo de consentimento. Sem API de IA própria. Login de candidatos sem plugin; importação JSON versionada; marcar manual. Exportação CSV com UTF-8 (BOM opcional), neutralização de fórmulas (`=`, `+`, `-`, `@` e separadores perigosos); PDF com fontes/acentos, paginação e nota de estimativa. Exportar JSON completo para restore pelo usuário. Preferir geração em cliente quando seguro e viável para reduzir armazenamento; se servidor gerar, link assinado curto, autorização antes de gerar e expurgo.
- UI tem overview, evolução, histórico, erros, revisões, simulados, configurações e administração agregada (portal separado preferencialmente). Métricas de tarefas e global segregadas. Testar estados sem dados, offline, expirado, parcial, erro, consentimento negado, método antigo e renderização móvel. Nenhuma ação destrutiva sem confirmação clara.

## 10. Empacotamento, referência e distribuição

Manifesto portátil `plugin.json` com `$schema` Agent Plugins 1.0, `name=tcf-canada-writing-coach`, versão semântica, `displayName=TCF Canada Writing Coach`, categoria `Education & Research`, descrição curta ≤30 caracteres. `mcp.json` com schema MCP portátil e URL HTTPS real a ser configurada após deploy, transport `streamable-http`, autenticação OAuth no formato da OpenAI (`extensions["com.openai"].auth`, ADR-17). Skills com frontmatter e `agents/openai.yaml` quando necessário; descrições de seleção claras e dependências reais, nunca IDs fictícios. Sem hook local ou stdio no pacote Web. Arquivo `.app.json`/compatibilidade somente para caminho de conexão privada que o exigir; pacote público conforme regras da OpenAI, sem referências de conta que não sejam publicáveis. Validar JSON/YAML/ZIP e recursos referenciados.

Importar a baseline anterior de correção, verificar digest do ZIP original `552f17a09a0c70d3b037a0f8bdb0f69ea8111b25b96e2b50a5ba43551a3e8f54` (calculado no pacote desta conversa). **16/12/2026:** o ZIP não existe mais; por decisão do proprietário, o conteúdo é `private/corrector-package` e o `SHA256SUMS` dessa pasta é a referência da baseline (digests no relatório do E2/E3, COR-01). Não publicar os seis PDFs anexados por padrão. Registrar para cada um título, edição, página, licença/condições, fonte e alternativa. Permissões de distribuição também importam para beta compartilhado. O CECR tem aviso de direitos autorais e condições de reprodução; exemplo de prova tem aviso de conservação/cópia. Preparar metodologia derivada em paráfrases, referências de seção e links oficiais verificados; preservar baseline privada fora do repositório público (ADR-11), que recebe somente a versão derivada aprovada; validar que Skills consultam recursos necessários e que não alegam consulta a documentos inacessíveis. Se precisar substituir recurso, registrar alteração e reaprovar metodologia. Não transformar documentos em conteúdo público apenas por estarem disponíveis online.

Distribuição: PoC em contas reais separadas; beta por fluxo suportado de importação/marketplace/conexão; backend comum e autenticação individual. Atualizar backend de forma compatível; mudanças em Skills/metadata exigem pacote/revisão conforme canal. Para publicação, registrar desenvolvedor e domínio, ícone, URLs públicas, política, termos, vídeo e fixtures de revisão, conforme requisitos atuais. Aprovação não garantida. O pacote público e o privado são gerados separadamente. As alterações de MCP não dispensam controles/revisão da plataforma. Nenhum deploy ou submissão está autorizado neste documento.

## 11. Operação, custo e continuidade

### 11.1 Ambientes e deploy

`local`: Supabase CLI + seed sintético; `test`: o projeto Free de teste da PoC (`tcf-poc`, `ca-central-1`), reaproveitado como ambiente de teste do produto, só com dados sintéticos, depois de retirados os objetos da PoC (com autorização do proprietário); `production`: só após aprovação. O Free permite 2 projetos ativos por conta, somando todas as organizações (POC-02 §2.3): criar produção ou um projeto isolado de restore pode exigir pausar outro projeto, sem perder evidências. CI: lint/typecheck, testes unitários, migrations + pgTAP, contract tests, build widget/portal, teste de empacotamento; deploy manual aprovado ou workflow protegido, sem segredos em logs. Migrações compatíveis expand/contract; backup antes de mudança destrutiva; rollback de app e plano de restore para schema. URLs distintas, secrets por ambiente. Não copiar produção em dev.

### 11.2 Limites e orçamento

Plano Free verificado tem limite nominal de banco de 500 MB e pode pausar após uma semana de inatividade; conferir quotas vigentes de invocações, egress, Auth, projetos e hospedagem web antes do deploy. Exemplo de planejamento: 100 usuários × 12 avaliações/mês × 20 KB ≈ 24 MB/mês de payload bruto; margem proposta de 400 MB úteis dá ~16,7 meses nesse cenário, mas índices, TOAST, WAL, metadata, sessões, versões e compressão podem alterar substancialmente. Medir `pg_database_size`, tamanhos por tabela/índice, bytes por avaliação, invocações, egress e uso de auth no beta. Alertas operacionais propostos 70/85/95%; ajustar após PoC. Não pagar automaticamente: limitar novas inscrições, oferecer exports, interromper novas escritas de modo transparente antes de falha; nenhum registro existente deve ser apagado para liberar espaço sem política/consentimento. Avaliar custos de domínio (subdomínio gratuito inicial), e-mail de autenticação, GitHub Actions, armazenamento externo e serviços de backup. Assinatura ChatGPT do usuário e limites da conta não são cobertos pelo orçamento do desenvolvedor.

### 11.3 Backups e restore

Alvo de planejamento: dump diário criptografado fora do Supabase, RPO ≤24h/RTO ≤48h medidos, não garantias. Usar Supabase CLI `db dump` ou `pg_dump` com estratégia documentada para schema, dados, roles/policies e recuperação de identidade/Auth; não supor que dump de tabelas `public` restaure `auth.users` e login. Verificar recursos de Auth/Storage/segredos que exigem backup/reconfiguração próprios; manter migrations e configuração sem segredos. Definir armazenamento externo disponível gratuito (ex.: volume pessoal criptografado com cópia independente); automatizar via executor autorizado com destino privado, monitorar falhas, guardar chave separada e nunca publicar dumps como artefatos públicos de CI. Como os logs e artefatos de Actions deste repositório são públicos (ADR-11), preferir executor fora dele; se usar Actions daqui, somente em `environment` protegido, com o dump criptografado antes de sair do runner, sem artefatos e sem conteúdo em log. Retenção proposta 30 dias. Teste de restore em ambiente isolado com dados sintéticos, reconciliação de IDs e conta, RLS, integridade, contagens e reaplicação de exclusões ocorridas após snapshot. Se backup não estiver disponível ou exceder quota, não afirmar perda zero: sinalizar no beta e suspender expansão. Dados recuperáveis via export manual mitigam perda entre backups.

## 12. Estratégia de testes e observabilidade

| Camada | Verificações |
|---|---|
| Unit | Contagem FEI, limites inclusivos, Unicode/contrações, mapeamentos IRCC, faixas, estatísticas, datas e filtros |
| DB | RLS cross-tenant, constraints, FK, transações, idempotência concorrente, consentimento, deadline e cascatas |
| MCP | Inspector, schemas, auth discovery/401, ferramentas corretas, erros de input, confirmação, retries, recursos UI |
| UI | Widget/portal, estados vazios/erro, gráficos, comparação, relógio/refresh, export CSV/PDF/JSON, acessibilidade |
| Pedagogia | Casos Tâches 1/2/3, três tarefas completas, limites, faltantes, fora do tema, cópia, francês/português, prompt injection, sem nota inventada; revisão humana, sem depender de igualdade exata de nota estocástica |
| End-to-end | Duas contas, duas conversas, opt-in/out, persistência, revisão, simulado, export/import, delete, backup/restore |

Logs estruturados: `correlation_id`, tool, status, latency, versão, código de erro, sem conteúdo de texto nem token. Métricas agregadas operacionais: sucesso/falha/timeout, duplicação evitada, uso de DB, latência, falha de backup. Alertas e runbook: auth indisponível, quota, outage, inconsistência de metodologia, incidentes de privacidade, revogação de credenciais. Definir thresholds após baseline real; não alegar SLA de fornecedor Free.

## 13. Riscos técnicos e critérios de decisão

| Risco | Severidade | Mitigação / gatilho |
|---|---|---|
| Amigo não instala plugin | Crítica | T0-08; decidir canal alternativo antes de avançar |
| Host exige confirmação de escrita | Alta | T0-09; UX explícita, pending/JSON; owner aceita mudança |
| Skill/arquivos não carregam | Alta | T0-07/11; recurso permitido e metodologia versionada; sem falsa citação |
| OAuth/MCP não funciona no runtime | Crítica | T0-01/02; teste metadata/transport/SDK; alternativa via ADR, não sem auth |
| Dados cruzados entre usuários | Crítica | RLS/FKs/RPC/testes A/B; bloquear release |
| Consentimento OAuth induzido: cliente registrado por terceiro (DCR aberto) com nome enganoso | Alta | Tela de consentimento recusa redirect fora da lista de hosts, mostra o destino e avisa; limpeza de clientes antigos; reavaliar CIMD/cliente fixo (BE-05, C-2 da PoC) |
| Token do cliente OAuth usado fora do MCP | Média | Tabelas fora da Data API, só funções em `api`; consentimento e exclusão de conta só por sessão própria (ADR-19) |
| Nota inconsistente por modelo/versão | Alta | Rubrica, casos de regressão, evidência humana, metodologia e versão; não garantir nota |
| Dados não salvos/duplicados | Crítica | Recibos, idempotência, transação, fallback JSON, retry |
| Quota/pausa/free tier | Alta | Capacidade, alerts, export, backup; sem custo automático |
| Reidentificação de grupo pequeno | Alta | Opt-in, threshold, supressão e coortes amplas |
| Direitos das referências | Alta | Matriz de licença, versão pública com paráfrases e links quando necessário |
| Revisão pública negada | Alta | Beta validado independente; submissão não presumida |
| Texto pessoal/sensível em produção | Alta | Minimização, avisos, acesso mínimo, retenção/exclusão, revisão de política |
| Exposição pelo repositório público (segredo, dado, baseline, evidência) | Alta | ADR-11; `.gitignore`, secret scanning e push protection, revisão do diff antes do push, evidências redigidas; segredo exposto é revogado e rotacionado |

## 14. Referências técnicas verificadas em 12/12/2026

Documentação consultada para confirmar capacidade arquitetural; não garante acesso em uma conta específica nem funcionamento de código ainda não executado. Revalidar antes de implementar/publicar.

- OpenAI — [Plugin development](https://developers.openai.com/plugins), [Skills](https://developers.openai.com/plugins/concepts/skills), [Build skills](https://developers.openai.com/plugins/build/skills).
- OpenAI — [Package your plugin](https://developers.openai.com/plugins/build/plugins), [Connect and test](https://developers.openai.com/plugins/deploy/connect-chatgpt), [Upload and submit](https://developers.openai.com/plugins/deploy/submission). Distinção entre conexão, pacote, workspace e diretório público.
- OpenAI — [Authentication](https://developers.openai.com/plugins/build/auth), [Build MCP server](https://developers.openai.com/plugins/build/mcp-server), [Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt), [MCP API/integration guidance](https://developers.openai.com/api/docs/mcp). Confirmações e superfícies dependem do host; testar.
- OpenAI — [Add UI to MCP server](https://developers.openai.com/plugins/build/chatgpt-ui), [Reference](https://developers.openai.com/plugins/reference), [Plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines), [Security & privacy](https://developers.openai.com/plugins/guides/security-privacy).
- Supabase — [Deploy MCP servers](https://supabase.com/docs/guides/ai-tools/byo-mcp), [MCP authentication](https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication), [OAuth 2.1 server](https://supabase.com/docs/guides/auth/oauth-server), [OAuth flows](https://supabase.com/docs/guides/auth/oauth-server/oauth-flows), [Edge Functions](https://supabase.com/docs/guides/functions), [Securing Edge Functions](https://supabase.com/docs/guides/functions/auth).
- Supabase — [Pricing](https://supabase.com/pricing), [Database backups](https://supabase.com/docs/guides/platform/backups). Free tier exige estratégia externa de backup.
- Cloudflare — [Pages platform limits](https://developers.cloudflare.com/pages/platform/limits/) (opção substituída pela Vercel na PoC, ADR-12; portal do produto decidido no TRK-08).

**Referências pedagógicas:** consultar índice da baseline `assessment-methodology.md` e seção 5 do PRD. Arquivos oficiais fornecidos pelo proprietário não estão republicados neste pacote documental.
