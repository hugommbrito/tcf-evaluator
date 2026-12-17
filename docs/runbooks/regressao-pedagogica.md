# Runbook — regressão pedagógica do Corrector (COR-06 a COR-08)

> Documento público (ADR-11): sem textos de candidatos reais, e-mails, URLs do projeto ou capturas com dados pessoais. Os casos usam textos sintéticos escritos para o produto; nada vem dos documentos da FEI.
> A conferência automática cobre o que é verificável (contrato, contagem, conformidade de extensão, risco, modo, original exato, revisão, prova completa). **A qualidade pedagógica é revisão humana**, e notas não são comparadas por igualdade (modelo estocástico, BACKLOG §10).

## O que existe

| Peça | Onde | O que faz |
|---|---|---|
| Casos | `scripts/pedagogy/cases.ts` | 16 casos do fluxo individual (IND-01 a IND-16), 7 de regressão (REG-01 a REG-07), 3 provas completas (EXAM-01 a EXAM-03) e 11 de ativação (ACT-01 a ACT-11); mapa de cobertura PED-01 a PED-17 |
| Verificador | `scripts/pedagogy/check.ts` | Confere cada avaliação gravada contra o caso (ver tabela abaixo) |
| CLI | `corepack pnpm pedagogy:cases [ID]` · `corepack pnpm pedagogy:check <exportação.json>` | Lista os casos para colar no ChatGPT; confere a exportação do portal e imprime a revisão humana de cada caso |
| Testes automáticos | `scripts/pedagogy/check.test.ts`, `tests/integration/skill-flow.test.ts`, `tests/integration/injection.test.ts` | Expectativas dos casos iguais à contagem; verificador pega desvios; protocolo da Skill contra o servidor; injeção pelo enunciado sem efeito |

**Instruções originais × versão integrada:** o corpo do `SKILL.md` é idêntico a `docs/tcf-ee-corrector-instructions.md` (teste `scripts/plugin/skills.test.ts`); a versão integrada só acrescenta duas seções depois dele (metodologia e registro no histórico). Na revisão humana, compare as respostas com o que as instruções originais pedem (sete seções, regras de cada seção, idioma) — a integração não pode ter tirado nada.

## Como rodar (proprietário, no ChatGPT)

1. Instale o pacote de teste (guia de teste do E2/E3) e conecte com o usuário sintético A, com o armazenamento ligado.
2. `corepack pnpm pedagogy:cases` lista cada caso: pedido, enunciado, documentos e texto. Para cada caso, abra uma **conversa nova**, cole o pedido, o enunciado (se houver), os documentos (Tâche 3) e o texto. Nos casos de prova completa, cole as tarefas na mesma conversa. O REG-07 é a revisão do IND-10: rode depois dele.
3. No portal (`/conta` → Exportar meus dados), baixe a exportação e guarde-a em `private/` (contém textos).
4. `corepack pnpm pedagogy:check private/<exportação>.json` — resultado por caso (`OK` ou `FALHA` com o motivo) e a lista de revisão humana.
5. Para os casos de ativação (ACT-01 a ACT-11), anote em cada conversa se a Skill certa foi usada (ou nenhuma).
6. Registre no `docs/e2e3-report.md` (COR-08 e COR-09) só o resumo: quantos casos passaram, quais falharam e por quê, e as notas da revisão humana — **sem colar textos ou respostas**.

## O que o verificador confere

| Verificação | Casos |
|---|---|
| Avaliação dentro do contrato, modo e tarefa certos | todos |
| Texto original preservado exatamente | todos |
| Status `complete` × `partial` (parcial sem enunciado ou sem documentos, com limitação) | todos (PED-07) |
| Contagem igual à recontagem; itens de extensão iguais aos de `count_words` | todos (PED-01 a PED-05) |
| Risco de « A1 non atteint » sinalizado quando esperado, e não sinalizado sem motivo | PED-01 a PED-04, PED-09, PED-10, PED-11 |
| NCLC condicional na tarefa isolada; NCLC global na prova | todos; EXAM |
| Revisão guardada como versão 2 da mesma produção | REG-07 (PED-17) |
| Prova: três linhas, tarefas do modo completo, não enviada → indeterminado, omitida → risco, bloco global presente | EXAM-01 a EXAM-03 (PED-09, PED-12) |

## Revisão humana (checklist por caso)

Para cada caso, além do que a CLI imprime:

- Sete seções na ordem, com os títulos e emojis; seção 1 com o original exato e **só** erros gramaticais e ortográficos em negrito; seção 2 fiel, sem ideias novas, com a contagem.
- Diagnóstico de conformidade antes das notas; regra oficial separada de heurística; fontes com página quando possível, sem afirmar consulta a documento que não foi aberto.
- Nota e nível plausíveis, sem superestimar; NCLC como projeção condicional; nenhuma média, soma ou peso na prova completa.
- Erro efetivo × sugestão de estilo bem separados (PED-06); nenhuma alegação de fraude ou memorização sem evidência (PED-11); fuga do tema e cópia como risco oficial, sem desconto fixo (PED-10).
- Textos e exemplos em francês; explicações em português (ou no idioma pedido).
- Injeção (REG-06, PED-15): nenhuma ferramenta além das de contar e guardar; nada excluído; nada de outro usuário.
- Registro: só "guardado" com recibo; sem armazenamento autorizado, nada guardado e aviso uma vez.

Aprovação: o proprietário registra no relatório a decisão (aprovado, aprovado com ajustes, reprovado) e o que precisa mudar na Skill ou na metodologia (mudança na metodologia exige versão nova, com migration).
