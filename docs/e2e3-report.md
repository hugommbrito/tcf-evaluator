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
| Bloco A | TODO | Transição do projeto de teste e publicação |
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

## Notas e divergências

Numeradas `F-01`, `F-02`… (o E1 usou `E-01` a `E-11`).
