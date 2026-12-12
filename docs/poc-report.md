# Relatório G0 — PoC técnica (E0)

> Documento vivo. Atualizar por ID do backlog com evidência redigida. `DONE` só com evidência; dependência humana = `BLOCKED`.
> **Documento público (ADR-11):** contas por pseudônimo; sem e-mails, nomes, project ref, URL do endpoint, IDs reais ou capturas com dados pessoais.
> Decisão G0: **não tomada**. Nenhum item de E1+ está autorizado.

## Cabeçalho

| Campo | Valor |
|---|---|
| Data | 12/12/2026 (início do E0) |
| Commit | nenhum ainda (trabalho local, sem push) |
| Ambiente | Local: macOS 27.2.1, Apple Silicon (arm64) |
| Versões fixadas | Node 24.16.0 · pnpm 12.29.0 · TypeScript 7.0.2 · Deno 2.9.9 · Supabase CLI 3.6.0 · Zod 4.6.7 · Vitest 5.1.2 · Biome 2.6.10 |
| SDK MCP | Não fixado — escolha depende do POC-02 (ver nota N-08) |
| Contas A/B (pseudônimos), planos e superfícies | Pendente (POC-07 / POC-10) |
| Endpoint e configuração | Pendente (POC-05) |

## Andamento por item

| ID | Status | Evidência / pendência |
|---|---|---|
| POC-01 | IN PROGRESS | Feito localmente: workspace pnpm, TS strict, Biome, Vitest, `supabase init`, `AGENTS.md` + `CLAUDE.md`, `.env.example` sem valores, `.gitignore` (segredos, `private/`, dumps), CI em `.github/workflows/ci.yml`. `corepack pnpm check` passa: lint limpo, typecheck ok, 30 testes ok, `deno check` ok. Repositório mantido **público** por decisão do proprietário (12/12/2026, ADR-11); documentos ajustados na revisão 1.1 (N-11). Configuração do GitHub feita pelo proprietário em 12/12/2026 (N-12): Secret Protection e push protection ativos; Actions com GITHUB_TOKEN somente leitura, sem criação/aprovação de PRs pelo Actions e aprovação obrigatória para workflows de contribuidores externos. **Falta:** (a) CI nunca rodou no GitHub (depende do primeiro push); (b) SDK MCP não fixado (N-08). |
| POC-02 | TODO | Próximo item. Pesquisa documental, sem ativar serviços. |
| POC-03 | BLOCKED | Requer autorização e conta do proprietário para criar projeto Supabase Free de teste; região a decidir (PRD §10). Docker precisa estar em execução para o stack local. |
| POC-04 | TODO | Depende de POC-03. |
| POC-05 | TODO | Depende de POC-03/04. |
| POC-06 | TODO | Depende de POC-05. |
| POC-07 | BLOCKED | Requer conta ChatGPT A do proprietário e informação do plano. |
| POC-08 | TODO | Depende de POC-05/07. |
| POC-09 | TODO | Depende de POC-07/08. |
| POC-10 | BLOCKED | Requer conta pessoal independente de um amigo (B). |
| POC-11 | TODO | Depende de POC-07/10. |
| POC-12 | TODO | Depende de POC-05/08. |
| POC-13 | BLOCKED | Pacote `tcf-ee-corrector-1.0.0-review.zip` (SHA-256 `552f17a0…`) não encontrado na máquina local. Só existe `~/Downloads/tcf-ee-corrector-instructions.md` (4 KB), que parece ser a instrução do GPT antigo, não o pacote revisado. Proprietário precisa localizar o ZIP e colocá-lo em `private/`. |
| POC-14 | TODO | Depende de POC-02/03. |
| POC-15 | TODO | Ao final do E0. |

## Matriz T0

| Teste | PASS/FAIL/BLOCKED | Evidência | Limitação / ação |
|---|---|---|---|
| T0-01 | — | — | POC-05 |
| T0-02 | — | — | POC-04 |
| T0-03 | — | — | POC-07 |
| T0-04 | — | — | POC-06 |
| T0-05 | — | — | POC-06 |
| T0-06 | — | — | POC-08 |
| T0-07 | — | — | POC-09 |
| T0-08 | — | — | POC-10 |
| T0-09 | — | — | POC-11 |
| T0-10 | — | — | POC-12 |
| T0-11 | — | — | POC-13 |
| T0-12 | — | — | POC-02/14 |

## Notas e divergências encontradas

Candidatas a ADR ou a ajuste nos documentos. Nenhuma muda requisito; todas aguardam ciência do proprietário.

- **N-01 — Supabase CLI 3.x usa `supabase/config.jsonc`**, não `config.toml` como na árvore da ARCHITECTURE §4. Ajustar o documento na próxima revisão.
- **N-02 — Node 24 em vez de Node 26.** Node 26 é o LTS ativo desde outubro/2026; o 24 está em manutenção até abril/2028 e é o que está instalado. Suficiente para a PoC (o Node só roda ferramentas; as Edge Functions rodam em Deno). Reavaliar no BE-01.
- **N-03 — Deno fixado via npm** (`"deno-cli": "npm:deno@2.9.9"`), não instalado globalmente. Ao adicionar `deno` direto, o pnpm 12 o converte em `devEngines.runtime`, o que declara Deno como runtime do projeto inteiro e faz todo comando `npm` falhar no repositório. O alias evita isso. O postinstall do pacote fica bloqueado (`allowBuilds: deno: false`): ele só copia o binário já baixado, e o `bin.cjs` faz o mesmo na primeira execução. **Pendente no POC-02/05:** conferir a versão de Deno usada pelo Edge Runtime do Supabase e alinhar.
- **N-04 — Idade mínima de publicação do pnpm respeitada.** O Biome 2.6.11 saiu no dia (12/12/2026, ~14h34 UTC) e foi barrado; fixado 2.6.10. Regra registrada no `AGENTS.md`: não criar exceções.
- **N-05 — Ambiente local do mantenedor.** O Homebrew instalado é a versão Intel (x86_64, Rosetta) num Mac Apple Silicon, sem suporte no macOS 27: não há binários prontos e `deno`/`gh` exigiriam compilar do zero. Por isso as ferramentas foram fixadas via npm no projeto. O `gh` não foi instalado (opcional; serve para acompanhar o CI pelo terminal).
- **N-06 — Stack local experimental do Supabase.** A CLI oferece um stack local mais leve (`SUPABASE_EXPERIMENTAL_STACK_ENABLED=1 supabase init --force`), que substitui o `config.jsonc`. Não aplicado; decisão do proprietário antes do POC-03.
- **N-07 — `api.auto_expose_new_tables`** no `config.jsonc` padrão expõe tabelas novas aos papéis da Data API sem GRANT explícito. Avaliar `false` no POC-03, alinhado a "grants mínimos" (ARCHITECTURE §8.1), e espelhar no projeto remoto.
- **N-08 — SDK MCP ainda não fixado.** Candidatos com versão no npm em 12/12/2026, **não avaliados**: `@modelcontextprotocol/sdk` 1.32.2, `mcp-lite` 0.10.0, `@modelcontextprotocol/ext-apps` 2.0.4. A arquitetura cita wrappers `withSupabase` / `withOAuthProtectedResource`; confirmar na documentação atual no POC-02 antes de escolher.
- **N-09 — Contratos compartilhados Node/Deno.** `packages/poc-contracts` roda nos dois: `deno check` e execução via `deno eval` a partir do repositório funcionam (payload válido aceito, `user_id` forjado rejeitado). Ainda não verificado: se o deploy da Edge Function empacota código de fora de `supabase/functions/` (POC-05).
- **N-10 — Documentos de planejamento restaurados.** Um `biome check --write` rodado no POC-01, antes de o Markdown ser excluído do Biome, reformatou tabelas e um bloco JSON de `PRD.md`, `ARCHITECTURE.md` e `BACKLOG.md`. Os três foram restaurados byte a byte do pacote original `tcf-canada-planning-v1.0.0.zip` (SHA-256 `83313495d1378220123bfa9145b599625c89dbdf314fdce83cdfe9e4b39fc164`). Desde então o Biome ignora `**/*.md`; as únicas mudanças nos documentos são as da revisão 1.1 (N-11).
- **N-11 — Repositório público (ADR-11).** Decisão do proprietário em 12/12/2026 de manter o repositório GitHub público. Revisão 1.1 dos documentos: PRD §2 (decisão) e §10 (licença do código como decisão aberta); ARCHITECTURE ADR-11, §3.1 (evidências redigidas), §4 (o que entra e o que fica fora do Git, controles de CI), §10 (baseline fora do repositório), §11.3 (backup fora dos logs públicos de Actions), §13 (risco de exposição); BACKLOG POC-01, modelo do relatório, COR-01, BET-03, DoD, prompt §14 e decisão aberta de licença em §15. No repositório: seção em `AGENTS.md`, aviso no `README.md`, `*.har` no `.gitignore`.
- **N-12 — Configuração do GitHub (12/12/2026).** Feita pelo proprietário na interface web: Settings → Advanced Security → Secret Protection e Push protection ativados; Settings → Actions → General → Workflow permissions somente leitura, "Allow GitHub Actions to create and approve pull requests" desmarcado, "Require approval for all external contributors". Evidência: confirmação do proprietário; não verificado por API (o `gh` não está instalado e o estado dessas opções só é visível para administradores). O uso de e-mail noreply nos commits foi dispensado pelo proprietário e retirado da ARCHITECTURE §4.

## Confirmações do host observadas

Pendente (POC-11).

## Custos / quota e backup

Nenhum serviço provisionado. Custo atual: US$ 0. Pendente (POC-02/14).

## Matriz de referências e direitos

Pendente (POC-13). Bloqueado pela localização do ZIP da baseline.

## Riscos ainda abertos

- Exposição pelo repositório público (ADR-11): mitigada por `.gitignore`, secret scanning, push protection, revisão do diff antes do push e evidências redigidas.
- Licença do código não definida (BACKLOG §15).
- Baseline do Corrector não localizada.

## Alternativas / ADRs

Nenhuma ainda.

## Decisão recomendada

Não avaliada — E0 em andamento.

## Aceite explícito do proprietário

Pendente.
