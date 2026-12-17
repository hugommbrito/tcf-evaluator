# TCF Canada Writing Coach

Corretor de Expression Écrite do TCF Canada integrado ao ChatGPT, com histórico e acompanhamento de progresso. Gratuito, sem monetização.

**Estado:** prova de conceito técnica (E0) concluída, com **G0 = GO** em 16/12/2026 ([relatório da PoC](docs/poc-report.md)). Fundação de dados e segurança (E1) aceita com **G1 condicional** em 16/12/2026 ([relatório do E1](docs/e1-report.md)). Em andamento: E2, Corrector integrado, e E3, Tracker e portal ([relatório do E2/E3](docs/e2e3-report.md)). Nenhum serviço de produção existe ainda. O código da PoC está na tag `poc-g0`.

## Documentação

- [PRD](docs/PRD.md) — o que o produto faz e por quê.
- [Arquitetura](docs/ARCHITECTURE.md) — como, com as decisões registradas (ADRs).
- [Backlog](docs/BACKLOG.md) — ordem de implementação e critérios de aceite.
- [Relatório do E1](docs/e1-report.md) — andamento da fundação, revisão de segurança da PoC e G1.
- [Relatório do E2/E3](docs/e2e3-report.md) — Corrector, Tracker, portal e transição do projeto de teste.
- [Relatório da PoC](docs/poc-report.md) — evidências, notas e divergências da PoC.
- [AGENTS.md](AGENTS.md) — regras para quem (pessoa ou agente) mexe no código.

## Rodando localmente

Pré-requisitos: Node 24.24.0 (veja `.nvmrc`; com nvm, rode `nvm use` na pasta), corepack (vem com o Node 24) e Docker em execução para o banco local.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm check                          # lint + tipos + testes + checagem Deno + varredura de segredos
corepack pnpm exec supabase db start         # Postgres local com as migrations
corepack pnpm test:db                        # testes pgTAP
```

O pnpm, o Deno e a Supabase CLI são fixados pelo próprio projeto. Não é preciso instalá-los globalmente.

Variáveis de ambiente: copie `.env.example` para `.env.local` e preencha na sua máquina. Nunca versione valores reais; antes de cada commit, rode `corepack pnpm check:secrets`.

## Repositório público

Este repositório é público. Não abra issues nem PRs com textos de candidatos, dados pessoais, capturas de conta ou segredos. Licença do código: ainda não definida.
