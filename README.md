# TCF Canada Writing Coach

Corretor de Expression Écrite do TCF Canada integrado ao ChatGPT, com histórico e acompanhamento de progresso. Gratuito, sem monetização.

**Estado:** prova de conceito técnica (E0) concluída, com **G0 = GO** em 16/12/2026 ([relatório](docs/poc-report.md)). Próxima fase: E1, fundação de dados e segurança. Nenhum serviço de produção existe ainda.

## Documentação

- [PRD](docs/PRD.md) — o que o produto faz e por quê.
- [Arquitetura](docs/ARCHITECTURE.md) — como, e o que a PoC precisa provar.
- [Backlog](docs/BACKLOG.md) — ordem de implementação e critérios de aceite.
- [Relatório da PoC](docs/poc-report.md) — andamento, evidências e pendências.
- [AGENTS.md](AGENTS.md) — regras para quem (pessoa ou agente) mexe no código.

## Rodando localmente

Pré-requisitos: Node 24.24.0 (veja `.nvmrc`; com nvm, rode `nvm use` na pasta) e corepack (vem com o Node 24).

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm check        # lint + typecheck + testes + checagem Deno
```

O pnpm, o Deno e a Supabase CLI são fixados pelo próprio projeto. Não é preciso instalá-los globalmente. O Supabase local (`corepack pnpm exec supabase start`) exige Docker em execução e só entra no POC-03.

Variáveis de ambiente: copie `.env.example` para `.env.local` e preencha na sua máquina. Nunca versione valores reais.

## Repositório público

Este repositório é público. Não abra issues nem PRs com textos de candidatos, dados pessoais, capturas de conta ou segredos. Licença do código: ainda não definida.
