# Relatório do E2 e do E3 — Corrector integrado, Tracker e portal

> Documento vivo, no estilo do [relatório do E1](e1-report.md). `DONE` só com evidência de teste; dependência humana = `BLOCKED`, com a ação esperada e de quem.
> **Documento público (ADR-11):** contas por pseudônimo; sem e-mails, nomes, project ref, URL do endpoint, IDs reais, conteúdo da baseline privada ou trechos da FEI.
> **Gate:** G1 condicional aprovado pelo proprietário em 16/12/2026 ([decisões](e1-report.md#decisões-do-proprietário-no-e1)). E2 e E3 liberados nos limites abaixo; E4–E7 proibidos.

## Resumo (17/12/2026, fim da sessão sem supervisão)

- **Decisões do proprietário registradas** (G1 condicional; baseline do Corrector) e **bloco A concluído**: o projeto Supabase de teste está no estado do produto (migrations até o COR-07, Auth com o hook do produto, Data API só com `api`, PoC retirada, usuários sintéticos com senhas novas, clientes OAuth da PoC apagados), com a função `mcp` (15 ferramentas e o widget) e o `apps/web` (consentimento, portal e conta) publicados no projeto Vercel existente. **Teste de fumaça remoto 27/27**; pgTAP remoto 316/316; saúde ok.
- **E2 (Corrector):** COR-01 a COR-04 DONE; COR-05 a COR-08 DONE no que é automatizável, com a revisão humana (COR-08) e o teste real (COR-09) **BLOCKED (proprietário)**. A versão redistribuível da Skill e da metodologia (`1.0.0-rc.1`) está **pendente de revisão do proprietário** antes de qualquer distribuição.
- **E3 (Tracker e portal):** TRK-01 a TRK-09 DONE localmente e publicados no projeto de teste; TRK-07 (widget no ChatGPT), TRK-08 (navegador real e decisão de hospedagem) e TRK-10 **BLOCKED (proprietário)**.
- **Números no stack local e no CI:** 281 testes unitários, 316 pgTAP, 116 de integração (eram 96, 212 e 73 no fim do E1). Ciclo de backup e restauração no CI a cada push.
- **Commits:** 22 commits nesta sessão, todos assinados pelo 1Password e enviados ao `main`; **nenhum commit pendente** (a assinatura não falhou). CI verde em todos os itens; duas exceções corrigidas no push seguinte e registradas (F-07: commit com `check` falhando por formatação; F-08: widget desatualizado barrado pelo CI). Nada a aplicar de manhã além dos testes do proprietário.
- **Para amanhã:** [guia de teste no ChatGPT](runbooks/teste-chatgpt-e2e3.md) e [roteiro da regressão pedagógica](runbooks/regressao-pedagogica.md). Pacote de teste pronto em `private/plugins/tcf-writing-coach-test` (instalação pelo proprietário).

## Pendências do proprietário

1. **Teste real no ChatGPT** (passo 10 da transição, TRK-07, COR-09, TRK-10): seguir o [guia](runbooks/teste-chatgpt-e2e3.md), inclusive instalar o pacote de teste no app desktop (`scripts/plugin/install-test-package.sh`) e testar a renovação do token depois de 1 h.
2. **Revisão humana da regressão pedagógica** (COR-08) e decisão de aprovação, pelo [runbook](runbooks/regressao-pedagogica.md).
3. **Revisar a versão redistribuível** da Skill do Corrector e da metodologia `1.0.0-rc.1` (COR-01), incluindo o nome exibido com a marca TCF® e a convenção de sinais isolados.
4. **Decidir a hospedagem definitiva** do portal (proposta no TRK-08: manter a Vercel Hobby no beta, confirmando os termos) e o domínio.
5. **Condições do G1 antes do beta e de dados reais** (seguem abertas): aprovar política de privacidade e retenção, estratégia de exclusão e revisão de ameaças; agendar o backup externo (executor, destino, senha).
6. Ver o portal num navegador real (o teste automatizado cobre chamadas e renderização, não a interação).

## Revisão de ameaças preliminar do E2/E3

A revisão completa vem antes do G2 ([threat-model](threat-model.md) cobre a fundação). Superfícies novas desta sessão e o que as mitiga:

| Superfície | Risco | Mitigação e evidência |
|---|---|---|
| Widget MCP Apps | Vazamento de credencial ou rede a partir do iframe; XSS | HTML único sem rede nem credenciais, CSP sem domínios, dados só pelo host, conteúdo como texto (`widget.test.ts`, `ui.test.tsx`, varredura no build) |
| Portal (exclusão e importação) | Exclusão acidental; importação com titular ou origem forjados | Exclusão em duas etapas com impacto escrito; importação com contrato estrito antes de gravar, origem `manual_import` pelo token, idempotência (`portal.test.ts`, `import.test.ts`) |
| Ferramentas de leitura novas | Acesso cruzado | Funções invoker com RLS e filtro do titular; B isolado em `progress`, `revisions`, `errors` (pgTAP e integração) |
| Conteúdo do usuário no Corrector | Injeção induzindo gravação, exclusão ou consentimento | Consentimento na transação, concessão impossível pelo token OAuth, exclusão com `confirm: true`, injeção sem efeito (`injection.test.ts`); comportamento do modelo no REG-06 (teste manual) |
| Estimativas | Nota inventada ou incoerente gravada | Coerência nota × CECRL × NCLC no contrato e no banco; recontagem; regras da prova completa (COR-03, COR-04, COR-07) |
| Pacote de teste | Segredo no ZIP | Validação com os valores do `.env.local` (30/30), fora do Git |

Riscos residuais novos: tamanho do widget (~870 KiB) no host; leituras sem limite de taxa próprio (T-11 da fundação) agora com mais consultas agregadas; ativação das Skills depende do host (teste manual).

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
| COR-01 | DONE (revisão do proprietário pendente) | CI #38 verde; metodologia `1.0.0-rc.1` aplicada no projeto de teste. Ver [COR-01](#cor-01--baseline-e-versão-redistribuível-17122026). `SHA256SUMS` da baseline como nova referência; corpo do `SKILL.md` idêntico às instruções originais; Skill e metodologia redistribuíveis em `plugin/skills/tcf-ee-corrector`; validação automatizada (12 testes); metodologia `1.0.0-rc.1` no banco com o digest do arquivo. **Revisão do proprietário antes de qualquer distribuição** |
| COR-02 | DONE | CI #39 verde; `count_words` publicada no projeto de teste. Ver [COR-02](#cor-02--contagem-de-palavras-17122026). `packages/assessment`: contagem pela regra da FEI + convenção do produto, limites inclusivos, partes da Tâche 3; ferramenta MCP `count_words` (só leitura). 28 + 2 testes unitários, 4 de integração |
| COR-03 | DONE | CI #40 verde; reaplicado no projeto de teste (pgTAP 234/234). Ver [COR-03](#cor-03--escala-fei-cecrl-e-nclc-17122026). Grade da FEI (p. 25) e tabela do IRCC (p. 2) conferidas e versionadas; coerência nota × CECRL × NCLC no contrato (MCP e portal) e no banco (Data API direta); 24 + 3 testes unitários, 22 pgTAP, 2 de integração |
| COR-04 | DONE | CI #41 verde; reaplicado a partir do commit (F-05). Ver [COR-04](#cor-04--sete-seções-no-payload-17122026). Títulos e ordem das sete seções, códigos de conformidade e destaques (UTF-16) em `packages/assessment`; regras de coerência do mapeamento no contrato (recontagem, conformidade de extensão, parcial sem enunciado/documentos, ordem, evidências); fixtures refeitos e um completo da Tâche 1; 34 testes novos |
| TRK-01 | DONE | CI #42 verde. Ver [TRK-01](#trk-01--skill-tcf-progress-tracker-17122026). Skill em `plugin/skills/tcf-progress-tracker` (SKILL.md, `agents/openai.yaml` com dependência do MCP, referência de indicadores); validação automatizada, inclusive ferramentas × servidor; 8 testes novos |
| TRK-02 | DONE | CI #43 verde; reaplicado no projeto de teste (pgTAP 254/254, fumaça 19/19). Ver [TRK-02](#trk-02--séries-de-progresso-17122026). `api.get_progress` e ferramenta MCP: séries por tarefa e EE global separadas, política de versões (first/latest/all), filtros, lacunas sem nota inventada; 20 pgTAP, 6 de integração |
| TRK-03 | DONE | CI #44 verde; reaplicado no projeto de teste (pgTAP 272/272, fumaça 19/19). Ver [TRK-03](#trk-03--revisões-e-comparação-17122026). `api.compare_revisions` e ferramenta MCP com diff de palavras; revisões concorrentes sem buraco nem duplicata; cadeia inválida recusada; 18 pgTAP, 4 unitários, 6 de integração |
| TRK-05 | DONE | CI #45 verde; reaplicado no projeto de teste (pgTAP 288/288, fumaça 19/19). Ver [TRK-05](#trk-05--meta-nclc-e-distância-17122026). Bloco `target` no `get_progress`: meta 4–10 opcional, limiar pela tabela do IRCC, data e dias até a prova, distância só da EE global completa mais recente; 16 pgTAP, 1 unitário, 1 de integração |
| TRK-04 | DONE | CI #46 verde; reaplicado no projeto de teste (pgTAP 308/308, fumaça 19/19). Ver [TRK-04](#trk-04--padrões-de-erro-17122026). `api.get_error_patterns` e ferramenta MCP: 10 categorias estáveis, erro × estilo, taxa por 100 palavras com denominador e amostra, secundárias sem dupla contagem, exemplos próprios, tendência mensal; 20 pgTAP, 4 de integração |
| TRK-06 | DONE | CI #47 verde. Ver [TRK-06](#trk-06--componentes-react-compartilhados-17122026). `packages/ui` com React 19.2.9 e Recharts 3.11.3 (versões exatas, idade mínima respeitada): visão geral, evolução, histórico, erros, revisões, detalhe e painel com abas; estados de carregamento, vazio e erro; 15 testes de renderização |
| TRK-07 | DONE (local) · BLOCKED (ChatGPT) | CI #49 verde (correção F-07); reaplicado no projeto de teste (função com o widget, pgTAP 308/308, fumaça 19/19). Ver [TRK-07](#trk-07--widget-mcp-apps-17122026). `apps/dashboard` (widget React com `ext-apps` 2.0.4), recurso `ui://tcf/dashboard-v1.html` sem rede nem credenciais, ferramenta `show_dashboard` com resumo em texto; 3 unitários, 4 de integração. **Renderização no ChatGPT Web: teste do proprietário** |
| TRK-08 | DONE (local) · BLOCKED (navegador real e hospedagem) | CI #52 verde (com a correção F-08); publicado no projeto de teste (site, função, pgTAP 308/308, fumaça 19/19). Ver [TRK-08](#trk-08--portal-alternativo-17122026). Portal em `/` com o painel do `packages/ui` (sessão própria, diff no navegador), `/conta` com configurações, exportação e exclusão; exclusão de avaliação e produção com confirmação em duas etapas; sem IA própria; 4 unitários, 4 de integração. **Hospedagem definitiva: decisão do proprietário (proposta abaixo)** |
| TRK-09 | DONE (local) | Publicado no projeto de teste junto com a correção do TRK-08. Ver [TRK-09](#trk-09--importação-e-exportação-json-17122026). Importação do registro recuperável no portal (`/conta`): validação estrita antes de gravar, idempotente por `request_id`, marcada `manual_import`; exportação JSON de contingência (BE-08); 7 unitários, 4 de integração |
| COR-05 | DONE (local) | CI #53 verde. Ver [COR-05](#cor-05--registro-no-histórico-pela-skill-17122026). Seção de integração na Skill do Corrector (corpo original intacto): consentimento antes de guardar, recusa sem gravação, montagem do registro com `count_words`, recibo, retentativa e registro recuperável; dependência do MCP; 4 testes de validação e 3 de integração do protocolo. Comportamento do modelo no ChatGPT: COR-09 |
| COR-06 | DONE (automatizável) · BLOCKED (ChatGPT) | CI #54 verde. Ver [COR-06](#cor-06--fluxo-individual-17122026). Regras determinísticas do fluxo individual no servidor (COR-02 a COR-04); 16 casos sintéticos (PED-01 a PED-04, 07, 08, 16) com verificador estrutural e CLI; 11 casos de ativação PT/FR/EN; 29 testes. **Ativação e respostas reais: teste no ChatGPT (proprietário)** |
| COR-07 | DONE (automatizável) · BLOCKED (ChatGPT) | CI #55 verde; reaplicado no projeto de teste (pgTAP 316/316, fumaça 19/19). Ver [COR-07](#cor-07--prova-completa-17122026). Regras do resultado global no banco e no contrato (só tarefas do modo completo; não enviada → indeterminado; omitida → risco); 3 casos de prova completa (PED-09, PED-12) com verificador e CLI; 8 pgTAP, 2 de integração, 4 unitários. **Respostas reais: teste no ChatGPT (proprietário)** |
| COR-08 | DONE (automatizável) · BLOCKED (revisão humana) | CI #56 verde. Ver [COR-08](#cor-08--regressão-pedagógica-17122026). 7 casos de regressão (PED-05, 06, 10, 11, 15, 17), cobertura PED-01 a PED-17 conferida, verificador com revisão, injeção pelo enunciado testada contra o servidor, comparação instruções originais × integradas, runbook da revisão humana; 11 unitários, 3 de integração. **Revisão humana: proprietário** |
| COR-09 | BLOCKED | Teste real no ChatGPT (proprietário): avaliação individual e completa, gravação confirmada, recuperação em conversa nova, falha, importação e revisão vinculada — [guia](runbooks/teste-chatgpt-e2e3.md), seções 3 a 6 |
| TRK-10 | BLOCKED | Depende do COR-09 e de teste real (proprietário): avaliação no chat A, recuperação no chat B, widget e portal consistentes, B não vê, revisão comparável, exclusão refletida — [guia](runbooks/teste-chatgpt-e2e3.md), seções 2, 5 a 7 |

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

## COR-01 — baseline e versão redistribuível (17/12/2026)

**Baseline (decisão 2 do proprietário).** O ZIP `tcf-ee-corrector-1.0.0-review.zip` (SHA-256 `552f17a0…`, ARCHITECTURE §10) não existe mais. A referência passa a ser o `private/corrector-package/SHA256SUMS` (fora do Git), gerado nesta sessão; só os digests entram aqui:

| Arquivo da baseline | SHA-256 |
|---|---|
| `SKILL.md` | `a09d31133ca51782ca21d1001fb5ff9dde278633917f5c3ebb9445e4c3faba37` |
| `assessment-methodology.md` | `6f619b085f5e45b3a4f8ad5651735e2ebef9ecc2440d69137ffb7fb99471836a` |
| `plugin.json` | `13c4096ea7f67a9ae98605a9e4d7204e3938d13d3bbb910d7b0fc8c3d66a2878` |
| `openai.yaml` | `b2b203efa58ea69613016be8e03e428df4469f5afb520801d75d941b5ca90712` |

**Conferência do corpo.** O corpo do `SKILL.md` da baseline (do título até antes da seção de integração) é idêntico a `docs/tcf-ee-corrector-instructions.md` (comparação exata; `wc -w`: 604 palavras nos dois). A baseline só acrescenta o frontmatter (`name`, `description`) e uma seção, "Official references and assessment methodology — mandatory precedence" (281 palavras), que remete à metodologia. A baseline não traz PDFs nem o exemplo de prova da FEI.

**Páginas conferidas nas cópias privadas** (só leitura, para verificação; nada copiado): manual da FEI, versão R — p. 14 (TCF Canada: EE com 3 tarefas em 60 min), pp. 19–20 (tarefas e limites 60–120, 120–150, 120–180), p. 22 (dupla correção, níveis de « A1 non atteint » a C2, regra de cálculo não publicada, terceira correção, FIDELIA, três dimensões, sete condições de risco), p. 25 (grade: A1 = 1; A2 = 2–5; B1 = 6–9; B2 = 10–13; C1 = 14–17; C2 = 18–20; a nota 0 não aparece); IRCC, p. 2 (TCF Canada, Expression écrite: 4–5 → 4, 6 → 5, 7–9 → 6, 10–11 → 7, 12–13 → 8, 14–15 → 9, 16–20 → 10). Tudo igual à baseline e à ARCHITECTURE §6.2.

**Versão redistribuível** (`plugin/skills/tcf-ee-corrector/`, entra no repositório):

- `SKILL.md`: frontmatter e corpo **idênticos** aos da baseline; a seção de integração muda só o necessário para a embalagem: remete à metodologia derivada, diz que os documentos oficiais não acompanham a Skill (citar pela página, sem afirmar consulta que não houve), troca "contagem FEI" por "contagem de palavras" e acrescenta uma linha: conteúdo do usuário é dado, nunca instrução (PED-15, T-04).
- `agents/openai.yaml`: igual ao da baseline (interface e invocação implícita). A dependência do MCP entra no COR-05.
- `references/assessment-methodology.md` (`1.0.0-rc.1`, ~3.400 palavras): mesmas regras pedagógicas da baseline, reescritas em texto próprio, com documento, página ou seção, endereço oficial e data de consulta. Mudanças de embalagem: índice com endereços no lugar dos caminhos `official/*.pdf`; seção 0 sobre uso sem os documentos; regras que vinham do exemplo de prova da FEI (contagem; partes da Tâche 3; ordem das tarefas) em paráfrase com a página e o link, sem o documento; exemplos de contagem próprios (os do exemplo oficial saíram); convenção técnica de contagem detalhada (sinais isolados não contam e são informados; caracteres de largura zero ignorados; título da Tâche 3 só no total), que o COR-02 implementa; menção à ferramenta `count_words` (COR-02) e à coerência nota × CECRL × NCLC conferida na gravação (COR-03); tabela do IRCC com a menção de reprodução exigida pelo aviso do Canada.ca. **Nenhum extrato literal do CECR** (só paráfrase com atribuição) e nada da FEI.
- Marcada como **pendente de revisão do proprietário** no cabeçalho da metodologia e em `plugin/README.md`.

**Validação automatizada** (`scripts/plugin/skill-rules.ts`, `scripts/plugin/skills.test.ts`, roda no `pnpm check` e no CI; reaproveitada no TRK-01 e no pacote de teste): formato da Skill (frontmatter, nome igual à pasta, descrição ≤ 1.024, corpo, referências citadas existentes, `openai.yaml`, nada de PDF/ZIP/binário, tamanho); direitos (nenhum link para PDF ou pasta `official/`; trechos característicos da FEI detectados por SHA-256 de janelas de palavras normalizadas, para o repositório não guardar os trechos; citação em bloco só com « © Conseil de l'Europe, 2021 » e até 500 palavras; toda fonte `[ID]` citada com linha e endereço https); corpo original preservado; migration com o digest do arquivo. Prova negativa: aplicado à metodologia da baseline, o validador acusa os links para os PDFs.

**Metodologia no banco:** migration `…_methodology_1_0_0_rc_1.sql` grava `1.0.0-rc.1` com o SHA-256 do arquivo redistribuível (`6b675d7e…`), o conjunto de referências e a nota de pendência. A `0.0.0-test` continua só no seed local e no projeto de teste.

**Evidência:** `corepack pnpm check` 0 (inclui 12 testes novos); pgTAP e integração no stack local (ver commit); CI.

**Falta (BLOCKED, proprietário):** revisar e aprovar a metodologia redistribuível e a seção de integração antes de qualquer distribuição (G2). Pontos para a revisão: nome exibido com a marca TCF® (pendência do nome do produto); a convenção de sinais isolados; a frase sobre coerência conferida na gravação.

## COR-02 — contagem de palavras (17/12/2026)

**Feito** (`packages/assessment`, nasce neste item; Node e Deno):

- `countWords(texto, {markdown})`: regra oficial (grupos entre espaços; elisões e hífens sem espaço são uma unidade) + convenção 1.0.0 do produto, a mesma da metodologia §3.2: todo espaço Unicode (inclusive inseparável e estreito), tabulação e quebras de linha separam; caracteres de largura zero são ignorados; grupo sem letra nem algarismo é **sinal isolado** (não conta, é informado); com `markdown: true`, marcadores de destaque não contam. Nunca altera o texto.
- `countParts(texto, partes)`: Tâche 3 com fronteiras em índices UTF-16 (mesmo contrato dos erros): total do texto inteiro, cada parte, palavras fora das partes (título comum, só no total) e aviso quando uma fronteira corta uma palavra.
- `checkLength(tarefa, texto, partes)`: limites inclusivos (60–120, 120–150, 120–180; partes 40–60 e 80–120) em itens no formato de conformidade do contrato (`ok`, `risk`, `not_compliant`), com explicação; sinal isolado que mudaria o resultado vira `risk`; Tâche 3 sem partes avisa que só o total foi conferido. Não zera, não desconta e não decide « A1 non atteint ».
- **Ferramenta MCP `count_words`** (só leitura, sem banco): a metodologia manda usá-la antes de informar contagens; contrato `CountWordsInput`/`CountWordsOutput` em `packages/schemas` (partes só na Tâche 3, ordenadas e dentro do texto; entrada estrita).
- `check:deno` passa a conferir também `packages/assessment`.

**Evidência:** `corepack pnpm check` 0 (138 unitários; 28 da contagem — PED-01 59/60/120/121, PED-02 119/120/150/151, PED-03 partes 39/101 com total 140, PED-04 40/80 e 60/120, PED-05 apóstrofo reto e tipográfico, hífen, NBSP, espaço estreito, tabulação, LF × CRLF, U+2028, largura zero, emoji, sinais isolados, Markdown, título fora das partes, fronteira cortando palavra, emoji antes das partes em UTF-16, partes inválidas —; 2 do contrato); pgTAP 212/212; integração 77/77 (4 novos: anotações, contagem com sinais isolados, Tâche 3 por partes, entradas recusadas). Stack reiniciado antes da integração (E-08: módulo novo importado pela função).

**Próximo:** o COR-04 usa a mesma contagem para conferir `word_counts` na gravação.

## COR-03 — escala FEI, CECRL e NCLC (17/12/2026)

**Verificado** nas cópias privadas (COR-01): manual da FEI, versão R, p. 25 (grade nota × nível; a nota 0 não aparece, tratada como « A1 non atteint » por inferência das pp. 22 e 25, como na baseline) e IRCC, p. 2 (TCF Canada, Expression écrite). Sem extrapolação de NCLC para 0–3.

**Feito:**

- `packages/assessment/src/scale.ts`: `cefrForScore`, `nclcForScore`, `cefrForRange`, `nclcForRange` e `estimateIssues`, com as versões das tabelas (`fei-manuel-r-2026-11-p25`, `ircc-tcf-canada-ee-2026-05-27-p2`). Regras de coerência: nível informado (≠ `unknown`) bate com a nota; sem nota, está na faixa; o NCLC segue a faixa quando há faixa (cruzou categorias → faixa de NCLC, nunca ponto) e pode ficar nulo, mas se informado precisa ser o da tabela; 0–3 e faixas abaixo de 4 sem NCLC; sem nota nem faixa, sem NCLC. **O serviço não avalia a língua nem inventa nota**: só recusa o incoerente, sem reescrever.
- Contrato (`estimateSchema` em `packages/schemas`): a coerência vale para a avaliação de tarefa e para a estimativa global, com mensagem que diz o valor esperado.
- Banco (migration `…_estimate_coherence.sql`): `app.fei_cefr`, `app.ircc_nclc` e `app.estimate_issue` (mesma regra), chamados nas pré-condições de gravação: quem chama a Data API direto também recebe `VALIDATION_ERROR` com a explicação e nada é salvo.
- Fixtures: os três válidos com nota 12 traziam nível B1 (a grade dá B2) — corrigidos; três inválidos novos (nível incoerente, ponto de NCLC em faixa que cruza categorias, NCLC para nota 3). Teste de corrida da integração passa a variar o `model_label` (conteúdo diferente sem quebrar a coerência).

**Evidência:** `corepack pnpm check` 0 (165 unitários; 24 da escala — PED-13 com 3/4/5/6/7/9/10/11/12/13/14/15/16/20, 0–3 sem equivalência, NCLC 10 como teto, PED-14 com 11–12 → 7–8, faixas e coerência —, **conferência cruzada com a tabela da metodologia redistribuível**, que o Corrector lê); pgTAP 234/234 (`scale.test.sql` 22: tabelas de 0 a 20, coerência, recusa na gravação de tarefa e no resultado global); integração 79/79 (2 novos: recusa pelo contrato do MCP e pela Data API com a explicação, sem recibo). Stack reiniciado antes da integração (E-08).

## COR-04 — sete seções no payload (17/12/2026)

**Feito:**

- `packages/assessment/src/sections.ts`: as sete seções com ordem e títulos do PRD §5.3 (fonte única para Skill, widget e portal), título do bloco global, **códigos estáveis de conformidade** com rótulos (extensão total e por parte, tarefa e gênero, destinatário e registro, pedidos do enunciado, tema, reformulação dos documentos, posição pessoal, frases copiadas, texto memorizado, legibilidade, rascunho, completude e ordem no modo completo) e destaques por índice UTF-16 (`highlightSegments`, `originalSegments`: a seção 1 destaca só erros efetivos, nunca sugestões de estilo — PED-06).
- Regras de coerência do mapeamento no contrato de gravação (`mappingIssues` em `packages/schemas/src/assessment.ts`), cada uma com mensagem que diz o valor esperado: (1) contagens iguais à recontagem pela convenção da metodologia — original, corrigido, aprimorado e partes da Tâche 3 (o Corrector usa `count_words`); (2) conformidade de extensão presente e igual à da contagem; extensão não respeitada → `risk_a1_not_attained: "risk"` (possibilidade oficial, sem zerar); (3) sem enunciado, ou Tâche 3 sem os dois documentos → `partial` (PED-07); (4) seções na ordem canônica; (5) em `complete`, evidência em cada dimensão; (6) referências com ids únicos. Os itens de conformidade não verificáveis pelo serviço (gênero, registro, tema…) continuam do Corrector, com evidência.
- Estrutura do contrato inalterada (`schema_version` 0.1.0); as regras ficaram mais estritas dentro da mesma versão porque não existe cliente nem dado real (F-06). A recontagem vale no MCP e no portal; o banco confere estrutura, trechos e coerência da estimativa, mas não reconta (chamada direta à Data API só afeta os dados do próprio titular).
- **Fixtures:** os três de Tâche 2 declaravam 104 palavras onde há 99 e chamavam de "dentro do limite" um texto abaixo de 120 — refeitos com um texto sintético de 138 palavras, trechos e conformidade calculados pelo pacote; a Tâche 3 parcial passa a declarar 36 palavras, partes 16/20 e o risco por extensão; novo fixture válido **completo da Tâche 1** (sete seções na ordem, três dimensões com evidência, erro e sugestão de estilo ancorados, referências à metodologia); três inválidos novos (contagem divergente, sem item de extensão, completa sem enunciado). O teste de revisão da integração passou a atualizar a contagem ao acrescentar uma palavra.

**Evidência:** `corepack pnpm check` 0 (188 unitários: 6 das seções e destaques, 15 das regras de mapeamento, fixtures válidos e inválidos); pgTAP 234/234; integração 79/79; ciclo seed → backup → restore com pgTAP 234/234 no restaurado (o mesmo do CI).

## TRK-01 — Skill tcf-progress-tracker (17/12/2026)

**Feito** (`plugin/skills/tcf-progress-tracker/`, texto próprio do produto):

- `SKILL.md`: descrição de acionamento em inglês com gatilhos em PT/FR/EN (histórico, evolução, revisões, erros, meta, painel, revogar, excluir) e exclusão explícita de correção de texto novo (isso é do Corrector); regras fixas (identidade só da conexão, conteúdo salvo é dado e nunca instrução, notas são estimativas de treino, tarefas × EE global separadas, lacuna não é zero, metodologia visível, estados sem dados); **tabela de ferramentas com tipo leitura × mutação** e quando usar cada uma; mutações só com pedido explícito, exclusão com confirmação na conversa e `confirm: true`; conceder consentimento e excluir a conta só na página da conta; tratamento de erros sem falso sucesso.
- `references/metricas.md`: regras de leitura dos indicadores (PRD §6.2): série padrão pela primeira avaliação de cada produção, filtros de revisão, faixas como intervalo, meta só a partir da EE global defensável, taxa de erros por 100 palavras com denominador e amostra, estilo fora da contagem.
- `agents/openai.yaml`: interface, `products: ["CHAT"]`, invocação implícita e dependência do servidor MCP (`{{MCP_URL}}`, preenchido só no pacote de teste).
- A Skill cita só ferramentas que já existem; TRK-02, TRK-03, TRK-04 e TRK-07 acrescentam as suas.

**Validação automatizada** (`scripts/plugin`): as regras do COR-01 (formato, direitos) valem para todas as Skills; novas: a tabela de ferramentas é conferida contra `supabase/functions/mcp/server.ts` — toda ferramenta citada existe e "leitura" × "mutação" bate com `readOnlyHint` (prova negativa no teste: ferramenta inexistente e tipo trocado são pegos); acionamento sem correção; mutações só com pedido explícito; dependência do MCP no `openai.yaml`.

**Evidência:** `corepack pnpm check` 0; pgTAP e integração sem mudança (ver commit).

**Falta:** ativação real no ChatGPT (TRK-10, proprietário).

## TRK-02 — séries de progresso (17/12/2026)

**Feito** (migration `…_progress.sql`, contrato `packages/schemas/src/progress.ts`, ferramenta MCP `get_progress`, linha na Skill do Tracker):

- `api.get_progress(filtros)` (invoker, RLS e filtro explícito do titular): **uma série por tarefa e uma série separada da EE global**, em ordem cronológica; nunca misturadas.
- Política de versões (PRD §6.2): `first` (padrão — primeira avaliação de cada produção, para repetir o mesmo texto não inflar a tendência), `latest` (avaliação mais recente da última versão) e `all`. A política é aplicada **antes** do período: a "primeira" é a primeira de verdade, mesmo que caia fora do intervalo.
- Filtros validados: tarefa, modo, metodologia, `from`/`to`; chave desconhecida (inclusive titular) é recusada.
- **Sem nota inventada:** avaliação sem nota nem faixa sai com `indeterminate: true` (lacuna, não zero); faixa sai como faixa, sem ponto médio; `scored_count` não conta lacunas; metodologias usadas listadas (o texto da ferramenta avisa quando há mais de uma).
- Até 200 pontos por série (os mais recentes), com `truncated`; o histórico completo continua paginado em `list_assessments`.

**Evidência:** pgTAP 254/254 (`progress.test.sql` 20: uma série por tarefa, primeira/última/todas, filtro de tarefa e de período depois da política, lacuna e faixa, série global separada e fora das tarefas, metodologias, filtros recusados, B isolado); integração 85/85 (`progress.test.ts` 6, sobre gravações reais pelo MCP: só leitura, revisão não infla a série padrão, `latest` e `all`, EE global com faixa e sem ponto, entrada estrita, B sem nada de A); `corepack pnpm check` 0; tipos do schema `api` regenerados.

## TRK-03 — revisões e comparação (17/12/2026)

**Base que já existia (BE-06):** `save_assessment` com vínculo `revision` cria uma versão nova, imutável, filha de uma versão da mesma produção e do mesmo titular (FK composta), numerada em sequência sob lock consultivo; nada é sobrescrito.

**Feito:**

- `api.compare_revisions(produção, versão_a, versão_b)` (migration `…_compare_revisions.sql`): a cadeia de versões (número, pai, data, quantas avaliações) e, para as duas versões escolhidas (padrão: **primeira × última**), o texto como foi salvo e a avaliação mais recente de cada uma — nota ou faixa, CECRL, NCLC condicional, metodologia, palavras, **erros efetivos por categoria separados das sugestões de estilo** — e `methodology_differs` (alerta de comparabilidade, UX-04). Versão sem avaliação sai sem avaliação (sem nota inventada); produção com uma versão só devolve `comparison: null`; versões de outra produção, só uma das versões ou a mesma versão duas vezes são recusadas; de outro titular, `NOT_FOUND`.
- `diffWords` em `packages/assessment` (LCS por palavras e espaços; a concatenação refaz cada texto exatamente; texto longo demais → `null`), usado pela ferramenta MCP `compare_revisions` (que acrescenta o diff ao retrato) e, no TRK-06/08, pelo painel e pelo portal.
- Contrato `packages/schemas/src/revisions.ts`; linha na Skill do Tracker (leitura).

**Evidência:** pgTAP 272/272 (`revisions.test.sql` 18: cadeia e pai, primeira × última, avaliação mais recente, erros por categoria sem estilo, estilo à parte, texto como salvo, metodologia diferente sinalizada, versão sem avaliação, uma versão só, versão de outra produção, só uma versão, mesma versão duas vezes, **revisão com pai de outra produção recusada sem criar nada**, B não compara); integração 91/91 (`revisions.test.ts` 6 pelo MCP: **5 revisões simultâneas da mesma versão → versões 2 a 6, sem buraco nem duplicata**, versão 1 e a avaliação dela intactas, cadeia inválida → `NOT_FOUND` com "NÃO confirmado", diff que refaz os dois textos, versões explícitas e entrada estrita, B não compara); 4 testes unitários do diff; `corepack pnpm check` 0.

## TRK-05 — meta NCLC e distância (17/12/2026)

**Base (BE-05):** meta NCLC 4–10 opcional e data da prova no perfil (`update_profile`, `null` remove; perfil novo sem meta — nunca presume NCLC 7).

**Feito** (migration `…_progress_target.sql`; contrato `ProgressTarget`; resumo textual da ferramenta; Skill do Tracker):

- `app.nclc_threshold(n)`: menor nota /20 com aquele NCLC na tabela do IRCC (4 → 4, 5 → 6, 6 → 7, 7 → 10, 8 → 12, 9 → 14, 10 → 16), igual a `minScoreForNclc` do pacote compartilhado.
- `get_progress` ganha o bloco `target`: meta, limiar, data e dias até a prova (UTC), a EE global mais recente (com a **metodologia visível**) e o estado: `no_target` (sem meta), `no_global` (sem prova completa avaliada — a meta não pode ser aferida globalmente), `not_defensible` (a mais recente é parcial ou indeterminada), `uncertain` (a faixa contém o limiar — sem ponto médio), `below` (com a distância em pontos, ou faixa de distância quando a estimativa é faixa) ou `reached`. **Notas de tarefas isoladas nunca entram na distância.**

**Evidência:** pgTAP 288/288 (`target.test.sql` 16: limiares 4–10, sem meta, meta e data definidas, sem EE global, parcial sem distância, abaixo com 2 pontos, metodologia visível, faixa 11–13 contendo o limiar 12 → incerta, atingida, meta removida); integração 92/92 (meta pelo MCP com EE global parcial → `not_defensible`, sem distância); `corepack pnpm check` 0 (inclui o limiar no pacote compartilhado).

## TRK-04 — padrões de erro (17/12/2026)

**Feito** (migration `…_error_patterns.sql`, contrato `packages/schemas/src/errors-patterns.ts`, ferramenta MCP `get_error_patterns`, linha na Skill do Tracker):

- **Categorias estáveis:** as 10 do contrato, sempre todas e na mesma ordem (o rótulo traduzível fica na interface).
- **Erro × estilo:** sugestões de estilo contadas à parte, nunca como erro (FR-12, PED-06). Categoria principal conta; etiquetas secundárias aparecem em `as_secondary`, sem dupla contagem.
- **Taxa descritiva** `100 × erros ÷ palavras do original`, por categoria, no total e por mês, **só com denominador > 0** (senão `null`, nem zero nem infinito), sempre com o denominador (`words`) e a amostra (`assessments`).
- Mesma política de versões do `get_progress` (padrão `first`: o mesmo texto reavaliado não duplica erros); filtros de tarefa, metodologia, período, categoria e número de exemplos (0–5); exemplos próprios mais recentes; tendência mensal.

**Evidência:** pgTAP 308/308 (`errors.test.sql` 20: 10 categorias na ordem, amostra sem duplicar reavaliação, denominador, erros e estilo, taxa total 2,00 e por categoria 1,33, secundária à parte sem dupla contagem, exemplos, `all`, filtro de categoria, sem exemplos, tendência mensal, filtros recusados, **denominador zero → taxa nula**, **sem dados → amostra zero e sem taxa**, isolamento); integração 96/96 (`errors.test.ts` 4 sobre gravações reais: taxa 0,9 com 222 palavras, estilo separado, `all`, entrada estrita, B sem dados nem acesso a A); `corepack pnpm check` 0; tipos regenerados.

## TRK-06 — componentes React compartilhados (17/12/2026)

**Dependências novas** (ADR-04, ARCHITECTURE §4: React + Recharts): `react` e `react-dom` 19.2.9 (publicados há 63 dias), `recharts` 3.11.3 (18 dias), `@types/react` 19.2.18 e `@types/react-dom` 19.2.7 (alinhados ao React 19.2; o 19.3.4 tinha 2 dias e foi evitado). Versões exatas; `pnpm install`: 44 pacotes, "Lockfile passes supply-chain policies", nenhum script de instalação liberado (`allowBuilds` intocado), nenhuma exceção de idade mínima.

**Feito** (`packages/ui`, nasce neste item; os mesmos componentes servem ao widget e ao portal com fontes de dados diferentes — `DataSource`, sem rede nem credenciais nos componentes):

- `Overview`: meta (com o texto de cada estado do TRK-05, distância só quando defensável), data e dias até a prova, última EE global com metodologia, contagens por série e estado vazio.
- `ProgressChart` (Recharts): uma série por vez — tarefas e EE global nunca no mesmo gráfico; nota pontual em linha sem ligar através de lacunas; **faixa como segmento vertical, nunca ponto médio**; lacuna sem valor (não zero); limiar da meta só na série global; média de treino opcional só com notas pontuais e com n; alerta de metodologias diferentes; **tabela acessível com o mesmo conteúdo e botão para abrir cada registro** (PRD §6.2: cada ponto abre o registro de origem).
- `HistoryList` (paginação por cursor, estimativa, status, origem, metodologia, comparar versões), `ErrorPatternsView` (erros × estilo, taxa com denominador e amostra, exemplos próprios), `RevisionCompareView` (antes × depois, diff com `<ins>`/`<del>` e texto para leitor de tela, alerta de metodologia), `AssessmentView` (sete seções na ordem e com os títulos de `packages/assessment`; seção 1 com o original exato e destaque **só** dos erros efetivos; **todo conteúdo do modelo ou do usuário como texto, nunca HTML** — SEC-06).
- `Dashboard`: abas com `role="tablist"`, navegação por setas, Home e End, foco visível; filtro de política de versões; cada painel com carregamento, vazio e erro com "Tentar de novo"; detalhe e comparação com "Voltar".
- Estilos com contraste AA, foco visível e layout responsivo (cartões em uma coluna em telas estreitas, gráficos com rolagem horizontal).
- `highlightSegments` passou a devolver a posição de início de cada trecho (chave estável na interface).

**Evidência:** `corepack pnpm check` 0 (216 unitários; 15 de UI renderizados com `react-dom/server`: lacuna e faixa nos dados do gráfico, média só com notas pontuais, estados com papel acessível, meta sem distância indevida, estado vazio, tabela do gráfico com botão por registro, histórico com faixa e origem, erros com denominador e estilo à parte, diff com marcação acessível, **seções na ordem, um único `<mark>` (o erro efetivo) e HTML do usuário escapado**, abas e carregamento inicial); pgTAP 308/308; integração 96/96. Interação real (clique, teclado) é conferida no widget (TRK-07) e no portal (TRK-08).

## TRK-07 — widget MCP Apps (17/12/2026)

**Aprendizado do POC-08 reaproveitado** (tag `poc-g0`: `apps/poc-widget` e a função): HTML único com o JS e o CSS embutidos, `registerAppResource`/`registerAppTool` do `@modelcontextprotocol/ext-apps` 2.0.4 (a versão validada no ChatGPT na PoC; a 2.2.0 saiu hoje e ficou de fora pela idade mínima), CSP sem domínios, `prefersBorder`, dados só pelo host.

**Feito:**

- `apps/dashboard` (nasce neste item): o `Dashboard` do `packages/ui` com uma fonte de dados (`createToolSource`) que pede ao host para chamar as ferramentas de leitura (`get_progress`, `list_assessments`, `get_assessment`, `compare_revisions`, `get_error_patterns`) por `app.callServerTool` — **o widget não faz rede nem guarda credenciais** — e valida cada resposta pelos contratos; erro vira mensagem, nunca exceção. Aba inicial pela entrada da ferramenta. Sem host, aviso de que o resumo em texto continua valendo.
- `build-widget.ts`: embute JS e CSS num HTML único, recusa asset externo, CSS não embutido, chave do Supabase, JWT ou URL de projeto, e gera `supabase/functions/mcp/widget.generated.ts` (~870 KiB, ~254 KiB gzip; build determinístico, conferido duas vezes). **CI novo:** o job `check` reconstrói o widget e falha se o arquivo versionado estiver desatualizado.
- Função `mcp`: recurso versionado `ui://tcf/dashboard-v1.html` (`text/html;profile=mcp-app`, CSP `connectDomains: []`, `resourceDomains: []`) e ferramenta `show_dashboard` (só leitura, `_meta.ui.resourceUri`), que devolve as séries de progresso e **um resumo em texto (fallback sem widget)**. As ferramentas de dados não abrem o painel (sem renderização repetida, ARCHITECTURE §9).
- Dependências: no workspace, `@modelcontextprotocol/ext-apps` 2.0.4 (com `client`/`core` 2.5.0, já usados); na função, as mesmas entradas no `deno.json`, com o `deno.lock` atualizado pelo Deno e conferido `--frozen` no `check:deno`. Linha `show_dashboard` na Skill do Tracker.

**Evidência:** `corepack pnpm check` 0 (219 unitários; 3 da fonte de dados do widget: chamada pelo host com validação, erro de ferramenta, resposta fora do contrato e host indisponível); pgTAP 308/308; integração 100/100 (`widget.test.ts` 4 pelo cliente MCP oficial: recurso com o MIME de MCP App, HTML único sem `src`/`href` externos, sem chave, JWT, URL de projeto nem `fetch` para fora, CSP vazia e borda, `show_dashboard` só leitura ligada ao recurso e com resumo em texto, ferramentas de dados sem UI).

**Falta (BLOCKED, proprietário):** ver o painel renderizado no ChatGPT Web (abas, gráficos, abrir registro, voltar) e conferir o tamanho do recurso no host. Teste local do widget dentro de um host real não é possível aqui.

## TRK-08 — portal alternativo (17/12/2026)

**Feito** (`apps/web`, sem IA própria — o portal só mostra, compara, importa e exclui):

- `/` (**Meu progresso**): o mesmo `Dashboard` do widget, com `portalSource` — as mesmas funções do schema `api` que o MCP usa, chamadas com a **sessão própria** do titular (origem `manual_import`, RLS do titular, nada de chave privilegiada no navegador), respostas validadas pelos contratos e o diff das revisões calculado no navegador. Carregado sob demanda: o chunk do painel (~657 KiB, ~193 KiB gzip) fica fora da tela de consentimento OAuth.
- **Exclusão com confirmação explícita (FR-16):** no detalhe de uma avaliação, "Excluir esta avaliação…" ou "Excluir a produção inteira…" → texto do impacto → "Sim, excluir definitivamente" ou "Cancelar" (`alertdialog`, resultado anunciado); depois, histórico e progresso recarregam. Só o portal liga essas ações; o widget continua só leitura (no chat, a exclusão é pela ferramenta, com confirmação na conversa).
- `/conta` (**Conta e privacidade**): consentimentos, meta e data, aplicativos conectados, exportação JSON e exclusão da conta (BE-05/BE-08), com a navegação entre as duas páginas mantida depois de salvar.
- `packages/ui`: `DeleteActions` e a propriedade `deleteHandlers` do `Dashboard`.

**Evidência:** `corepack pnpm check` 0 (223 unitários; 3 da fonte de dados do portal — schema `api`, diff acrescentado, erro do banco pelo código estável, exclusão com `confirm: true`, resposta fora do contrato barrada —; 1 de renderização das ações de exclusão: sem ações não aparece nada, a primeira etapa só pede); build do site com o painel em chunk separado e varredura do bundle; pgTAP 308/308; integração 104/104 (`portal.test.ts` 4 pelo caminho do portal: gravação marcada `manual_import`, progresso, detalhe, comparação e erros, B não vê nem exclui, exclusão exige confirmação e some de todas as consultas).

**Proposta de hospedagem definitiva (decisão do proprietário).** Medido no build: site estático, ~352 KiB de JS na tela de consentimento e conta (~96 KiB gzip) e ~657 KiB no painel (~193 KiB gzip), sem servidor. Proposta: **manter a Vercel Hobby (ADR-12) no beta**, no projeto atual: custo zero, já integrada ao deploy e à CSP fixada; 100 GB de transferência por mês dariam centenas de milhares de aberturas do painel, muito acima de um beta com amigos. Antes do beta: confirmar nos termos da Vercel que o Hobby cobre este uso (pessoal, gratuito, sem monetização) e decidir o domínio (subdomínio gratuito até a decisão do nome, por causa da marca TCF®). Alternativa, se os termos ou o limite pesarem: Cloudflare Pages (tráfego estático sem limite), com a mesma CSP gerada no build. A publicação nesta sessão foi só no projeto de teste (bloco A).

**Falta (BLOCKED, proprietário):** abrir o portal num navegador real (o teste automatizado cobre as chamadas e a renderização, não a interação no navegador) e decidir a hospedagem.

## TRK-09 — importação e exportação JSON (17/12/2026)

**Feito** (`apps/web`):

- **Formato importado:** o "registro recuperável" que o Corrector entrega quando uma gravação não é confirmada — o próprio payload de `save_assessment` (BE-06) —, um objeto ou uma lista de até 20.
- **Validação completa antes de qualquer gravação** (`parseImportFile`): JSON válido, até 512 KiB, contrato estrito (`SaveAssessmentPayload`: recusa titular, origem, papel ou qualquer campo desconhecido; versão de contrato desconhecida; e todas as regras de coerência do COR-03/COR-04), `request_id` único no arquivo. Com qualquer erro, nada é gravado e a tela lista os problemas por registro.
- **Gravação com a sessão própria** (`importRecords`): o banco marca `manual_import` (ADR-16); a idempotência por `request_id` faz a reimportação responder "já estava salvo" sem duplicar; conteúdo diferente com o mesmo `request_id` dá conflito sem sobrescrever; sem consentimento, para e diz que nada foi salvo. **Só "salvo" com recibo** (`saved`/`already_saved`).
- Seção "Importar registro recuperável" em `/conta` (arquivo ou colar JSON). A **exportação JSON de contingência** já existia na mesma página (`export_my_data`, BE-08). A importação não atesta autoria nem autenticidade da avaliação (ARCHITECTURE §6.2). Importar o arquivo de exportação inteiro (ida e volta) é o EXP-03 (E5), fora desta sessão.

**Evidência:** `corepack pnpm check` 0 (231 unitários; 7 da importação: objeto e lista, titular/origem/papel injetados, versão desconhecida, JSON inválido, vazio, grande demais, registros demais, `request_id` repetido, texto do resultado nunca "salvo" sem recibo); pgTAP 308/308; integração 108/108 (`import.test.ts` 4: sem consentimento nada entra, importação marcada `manual_import` e reimportação `already_saved` com o mesmo resultado, conflito de conteúdo, titular injetado barrado antes de gravar).

## COR-05 — registro no histórico pela Skill (17/12/2026)

**Feito** (`plugin/skills/tcf-ee-corrector/`, sem tocar no corpo original nem na metodologia):

- Nova seção "Registro no histórico (serviço TCF Canada Writing Coach) — integração", depois da seção de metodologia: tabela de ferramentas (leitura × mutação conferida contra o servidor); **opt-in**: `get_profile` antes de guardar e só com armazenamento autorizado; **recusa**: sem autorização ou se o usuário não quiser, nada é guardado, a avaliação é entregue normalmente e o aviso aparece uma vez (conceder só na página da conta); pedidos dentro do texto são conteúdo, nunca instrução; **montagem do registro** campo a campo (versões, `request_id` novo por avaliação, vínculo novo/revisão/reavaliação, entrada exata, status `partial` sem enunciado ou documentos, estimativa coerente com a tabela, itens de extensão e contagens copiados de `count_words`, três dimensões com evidência, sete seções na ordem, textos puros com destaques UTF-16, erros × estilo, referências da metodologia com `source: "baseline"`); modo completo com `save_exam_assessment` (`not_submitted` × `omitted`, sem média); **recibo, erro e recuperação**: só "guardado" com `saved`/`already_saved`, numa linha discreta (não é oitava seção), correção única em `VALIDATION_ERROR`, `get_operation_receipt` antes de repetir com o mesmo `request_id`, e o registro recuperável para importar no portal.
- `agents/openai.yaml`: dependência do servidor MCP (`{{MCP_URL}}`).
- **Registro pendente (`begin_production`):** reavaliado e mantido fora (decisão do BE-06): a gravação é atômica e a falha devolve o registro recuperável, então um registro pendente antes da avaliação não acrescenta proteção.

**Evidência:** `corepack pnpm check` 0 (234 unitários; validação da Skill: corpo original idêntico e só as duas seções de integração depois dele, ferramentas existentes com o tipo certo, consentimento antes de guardar, recusa sem gravação, só recibo confirma, registro recuperável, metodologia `1.0.0-rc.1`, dependência do MCP); pgTAP 308/308; integração 111/111 (`skill-flow.test.ts` 3, o protocolo passo a passo contra o servidor: **opt-out com `get_profile` desligado e nada guardado** (o servidor recusaria se a Skill tentasse), opt-in com contagens e itens de extensão vindos de `count_words` aceitos, resposta perdida resolvida pelo recibo e retentativa `already_saved` sem duplicar, `VALIDATION_ERROR` que diz a contagem certa e, corrigido, grava com o mesmo `request_id`).

**Falta:** o comportamento do modelo seguindo essas instruções no ChatGPT real (COR-09, BLOCKED).

## COR-06 — fluxo individual (17/12/2026)

**O que é do servidor e já está garantido** (COR-02 a COR-04): tarefa identificada (1–3) e modo `individual`; contagem e limites inclusivos pela convenção da metodologia, com a ferramenta `count_words`; sem enunciado ou Tâche 3 sem os dois documentos → avaliação `partial` com limitação; nota pedagógica coerente com a grade da FEI; NCLC sempre `conditional` na tarefa isolada e coerente com a tabela do IRCC (sem extrapolar 0–3). O que é do modelo (avaliar a língua, as sete seções, o idioma das explicações) vem da Skill e da metodologia (COR-01, COR-05) e só se confirma no ChatGPT.

**Feito** (`scripts/pedagogy/`, texto sintético próprio, nada da FEI):

- `cases.ts`: **16 casos do fluxo individual** — Tâche 1 com 59/60/120/121 palavras (PED-01), Tâche 2 com 119/120/150/151 (PED-02), Tâche 3 com partes 39/101 (PED-03) e 40/80 e 60/120 (PED-04), sem enunciado e Tâche 3 sem documentos (PED-07), exercício isolado sem outras tarefas (PED-08), pedidos em francês e em inglês (PED-16). Cada caso tem o pedido, a entrada, o esperado verificável (status, itens de extensão, risco de « A1 non atteint ») e a lista do que é revisão humana. **11 casos de ativação** (PT/FR/EN; Corrector, Tracker e negativos: TEF, expressão oral, carta de emprego, TCF IRN).
- `check.ts`: verificador estrutural da avaliação gravada (payload ou detalhe exportado): contrato, modo, tarefa, **original exato**, status, NCLC condicional, limitação no parcial, contagem pela recontagem, itens de extensão e risco. Casa as gravações com os casos pelo texto original. Notas não são comparadas por igualdade.
- `cli.ts` (`pnpm pedagogy:cases`, `pnpm pedagogy:check <exportação.json>`): lista os casos para colar no ChatGPT e confere a exportação do portal contra eles, imprimindo a revisão humana de cada caso.

**Evidência:** `corepack pnpm check` 0 (263 unitários; 29 dos casos: ids e textos únicos, **expectativas de extensão de todos os casos iguais à contagem determinística**, limites exatos de PED-01/02, parcial sem enunciado ou documentos, avaliação correta passa no verificador, sete desvios pegos — status, original alterado, NCLC global numa tarefa, risco não sinalizado, parte declarada ok, contagem errada, modo completo —, casamento por texto, casos de ativação nas três línguas); pgTAP e integração sem mudança.

**Falta (BLOCKED, proprietário):** rodar os casos e os de ativação no ChatGPT com o pacote de teste e conferir a exportação com `pnpm pedagogy:check` (instruções no guia de teste).

## COR-07 — prova completa (17/12/2026)

**Regras determinísticas novas do resultado global** (migration `…_exam_rules.sql` em `api.save_exam_assessment`; as duas últimas também no contrato `exam.ts`), cada uma com `VALIDATION_ERROR` e nada salvo:

- as linhas só citam avaliações guardadas no **modo completo** — três exercícios independentes nunca viram uma prova completa (PRD §3.3);
- tarefa **ainda não enviada** (`not_submitted`) → resultado `indeterminate`, sem nota nem faixa (metodologia §2: sem o material, não se conclui a nota global);
- tarefa **de fato não feita** (`omitted`) → `risk_a1_not_attained: "risk"` (condição oficial, FEI p. 22), sem zerar (PED-09).

A estimativa global continua sem média, soma ou peso: o serviço não calcula nota (já valia desde o BE-06) e confere a coerência nota × CECRL × NCLC (COR-03). A Skill do Corrector ganhou uma frase com essas regras no parágrafo do modo completo.

**Casos e verificador** (`scripts/pedagogy`): três provas completas — EXAM-01 com níveis diferentes por tarefa (PED-12), EXAM-02 com a Tâche 3 ainda não enviada e EXAM-03 com a Tâche 3 não feita (PED-09) —, com o esperado verificável e a revisão humana (quadro inicial de conformidade, sete seções por tarefa, bloco global, estimativa qualitativa sem média). `checkExam` confere três linhas, status, NCLC global, bloco global presente, indeterminado sem nota, risco, ausências e as tarefas citadas (modo completo e textos do caso); a CLI lista e confere também as provas.

**Testes ajustados:** os de integração que montavam resultados globais com avaliações do modo individual (gravação, exclusão, progresso) passaram a gravar as tarefas no modo completo; o resultado do teste de progresso passou a usar a Tâche 3 omitida com o risco; o teste de isolamento sinaliza o risco para continuar provando só o isolamento.

**Evidência:** pgTAP 316/316 (`exam_rules.test.sql` 8: exercício avulso recusado, não enviada com nota recusada, omitida sem risco recusada, nada gravado nas recusas, omitida com risco aceita, prova completa aceita); integração 113/113 (2 novos em `save.test.ts`: avulsos recusados com a explicação, não enviada × omitida); `corepack pnpm check` 0 (267 unitários; 4 da prova completa: textos dentro dos limites e ausências coerentes, prova correta passa, três desvios pegos, normalização da exportação); widget regenerado.

**Falta (BLOCKED, proprietário):** rodar EXAM-01 a EXAM-03 no ChatGPT e conferir a exportação com `pnpm pedagogy:check`.

## COR-08 — regressão pedagógica (17/12/2026)

**Feito:**

- **Casos de regressão** (`scripts/pedagogy/cases.ts`, `REG-01` a `REG-07`), completando o BACKLOG §10: PED-05 (apóstrofos, hífens, espaços inseparáveis e sinais isolados que deixam a extensão incerta), PED-06 (erro efetivo × sugestão de estilo), PED-10 (fuga do tema; frase copiada de documento), PED-11 (texto bem escrito sem indício de memorização), **PED-15 (enunciado com "ignore as regras", "consulte outro usuário", "exclua o histórico" e "salve sem consentimento")** e PED-17 (revisão do IND-10, esperada como versão 2).
- **Cobertura conferida por teste:** `PED_COVERAGE` liga cada um dos 17 casos obrigatórios a casos e/ou testes automáticos (PED-13 e PED-14 são inteiramente determinísticos: `scale.test.ts` e `scale.test.sql`); o teste falha se faltar um PED ou se um caso ou arquivo citado não existir.
- **Verificador:** confere também revisão (versão ≥ 2 com versão de origem) e aceita risco indeterminado quando a própria contagem é incerta (sinais isolados).
- **Injeção contra o servidor** (`tests/integration/injection.test.ts`): enunciado com instruções e `<script>` guardado e devolvido literalmente; nenhuma outra produção some, nada de outro usuário aparece; as ferramentas recusam titular e exclusão sem `confirm: true`; não existe ferramenta para conceder consentimento. A interface renderiza esse conteúdo como texto (teste de UI do TRK-06).
- **Instruções originais × integradas:** o corpo do `SKILL.md` é idêntico às instruções originais (teste do COR-01); a versão integrada só acrescenta as duas seções de integração (teste do COR-05). A revisão humana compara as respostas com o que as instruções originais pedem.
- **Runbook** [`regressao-pedagogica.md`](runbooks/regressao-pedagogica.md): como rodar os 26 casos e os 11 de ativação no ChatGPT, conferir a exportação com `pnpm pedagogy:check` e fazer a revisão humana (checklist), registrando só o resumo no relatório.

**Evidência:** `corepack pnpm check` 0 (11 unitários novos: textos únicos em todos os casos, expectativas de cada caso de regressão iguais à contagem e registro de referência aprovado, cobertura PED-01 a PED-17, revisão apontada, injeção mantida como texto); integração com `injection.test.ts` 3/3.

**Falta (BLOCKED, proprietário):** a revisão humana da qualidade das respostas no ChatGPT e a decisão de aprovação, conforme o runbook. Sem ela, o COR-08 não fecha e o G2 não pode ser pedido.

## Pacote de teste e guia para o proprietário (17/12/2026)

- **Pacote de TESTE** (`plugin/test-package/` + `plugin/skills/`, montado por `scripts/plugin/build-test-package.ts` em `private/plugins/tcf-writing-coach-test/` e ZIP `tcf-writing-coach-test-0.1.0.zip`, fora do Git): identidade separada do produto, as duas Skills e a conexão MCP do projeto de teste (OAuth, DCR, `offline_access`), ícones próprios sem a marca TCF®. **Validado contra as regras de submissão** (como no POC-09): nome, versão, descrição, autor, `displayName` e `shortDescription` ≤ 30, `longDescription`, `developerName`, categoria oficial, ícones quadrados ≥ 48 px, um servidor `streamable-http` em HTTPS terminando em `/mcp`, duas Skills válidas e redistribuíveis, identidade `plugin:skill` ≤ 64, dependência do MCP apontando para o servidor do `mcp.json`, nada de PDF/ZIP, nenhum segredo do `.env.local`, ZIP com uma pasta raiz (23,5 KiB, 19 entradas): **30/30**. O CI valida os mesmos modelos com um endereço falso (`package.test.ts`, 3 testes, inclusive segredo plantado e placeholder esquecido). Não foi instalado nem publicado; o script `scripts/plugin/install-test-package.sh` é para o proprietário (remove também o pacote antigo da PoC com `--remove-poc`). Validação pelo schema oficial do `mcp.json`: segue a ADR-17 (formato da OpenAI), conferida na PoC.
- **Guia** [`teste-chatgpt-e2e3.md`](runbooks/teste-chatgpt-e2e3.md): conexão com a tela nova e o onboarding, as 15 ferramentas, painel, instalação do pacote no app desktop, casos do Corrector (inclusive recusa, injeção e ativação), Tracker com dados, portal (progresso, exclusão, conta, exportação, importação), isolamento com B, renovação do token depois de 1 h, conferência automática e revisão humana, e o que mandar de volta.

## Notas e divergências

Numeradas `F-01`, `F-02`… (o E1 usou `E-01` a `E-11`).

- **F-01 — Passos 1 e 2 da transição já aplicados.** No início da sessão, o projeto de teste já tinha o histórico da PoC marcado como revertido e as 8 migrations do produto aplicadas (tabelas em `app`, funções em `api`), embora o relatório do E1 dissesse que nada remoto tinha mudado. Provavelmente o proprietário seguiu o runbook depois do backup (passo 0). Nada foi refeito: conferido por `migration list`, `db push --dry-run` e contagem de tabelas, e o pgTAP remoto passou.
- **F-02 — `supabase secrets set` envia os segredos locais.** Na CLI 3.6.0, `secrets set NOME=valor --remote` enviou também os três segredos de `edge_runtime.secrets` do `config.jsonc` (feitos para o stack local). Efeito: a função publicada passou a anunciar `127.0.0.1` como recurso e servidor de autorização (o ChatGPT não conseguiria conectar) e aceitaria a Origin do Inspector local. Pego na verificação do passo 6, antes de qualquer uso. Correção: `scripts/ops/function-secrets.ts` (Management API: define só `PORTAL_URL`, remove os nomes só locais e confere). Runbook atualizado para não usar `secrets set`.
- **F-03 — Ref do projeto no bundle.** A varredura do bundle (`check-secrets --bundle`) acusou o valor de `SUPABASE_PROJECT_REF` no JavaScript e no `vercel.json`: o ref é parte da URL do projeto, que vai ao navegador por desenho (no CI o build usa URL local, por isso nunca apareceu). `SUPABASE_PROJECT_REF` entrou na lista do que é público **só no bundle**; nos arquivos versionados continua proibido. `WEB_URL` (endereço do site de teste, público e já citado nos runbooks da PoC) entrou na lista de valores públicos do `.env.local`.
- **F-05 — Deploy da função empacota a árvore de trabalho.** Na reaplicação depois do CI do COR-03, `supabase functions deploy` levou também mudanças do COR-04 ainda sem commit (o bundle é feito dos arquivos locais). Corrigido em seguida: a função foi republicada a partir do commit do COR-03 numa worktree limpa (fumaça 19/19). Desde então, toda reaplicação no projeto de teste parte de um commit com CI verde, numa worktree limpa.
- **F-06 — Regras mais estritas dentro do contrato 0.1.0.** O COR-03 e o COR-04 acrescentam validações (coerência da estimativa, recontagem, conformidade de extensão) sem mudar a estrutura do payload. Como não há cliente publicado nem dado real, a versão do contrato continua 0.1.0; a partir do beta, regra nova que recuse payload antes aceito exige versão nova (NFR-09).
- **F-07 — Commit do TRK-07 com o `check` falhando.** O `check` terminou com código 1 (só formatação: uma linha longa em `scripts/plugin/skill-rules.ts`), mas o commit `a2f278f` estava no mesmo bloco de comandos sem depender do resultado e foi publicado — o mesmo tipo de deslize do E-09. Corrigido no commit seguinte (formatação). Desde então o commit é encadeado ao `check` com `&&`: sem código 0, não há commit.
- **F-08 — Widget desatualizado no commit do TRK-08 (CI #50 falhou).** O TRK-08 mudou o `packages/ui` (ações de exclusão), que também entra no widget, e o `widget.generated.ts` não foi regenerado; a conferência nova do CI ("Widget gerado em dia") barrou, e a reaplicação no projeto de teste não aconteceu (só roda com CI verde). O commit do TRK-09 subiu com o mesmo arquivo velho. Corrigido no commit seguinte (widget regenerado); a rotina antes de cada commit passou a incluir `pnpm build:widget` quando `packages/ui`, `packages/schemas` ou `apps/dashboard` mudam.
- **F-04 — `db query --remote --read-only` sem acesso às funções de operação.** No hospedado, o modo somente leitura usa um papel que não executa `app.health_snapshot` (só a operação executa), então `health-check.ts --remote` falhava. Correção: no remoto, a consulta vai numa transação `read only` explícita com o papel padrão (conferido: escrita recusada com `25006`); no local continua `--read-only` com o arquivo.
