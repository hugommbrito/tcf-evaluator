# Roteiro — T0-09: confirmações de escrita, recusa, falha e retentativa (POC-11)

> **Histórico (E0):** os scripts e comandos citados aqui saíram da árvore no BE-01 e estão na tag `poc-g0` (`git checkout poc-g0`). Registro mantido como evidência da PoC.

> Objetivo: observar o comportamento **real** do ChatGPT ao gravar pelo servidor MCP da PoC e confirmar que nunca há falso "salvo". O resultado decide a experiência de "salvar automaticamente" do PRD (C-5 do relatório).
> Documento público (ADR-11): registre evidências sem e-mail, URL do projeto, tokens ou capturas com dados pessoais.

> Faz parte do [guia de testes no ChatGPT](poc-teste-chatgpt.md) (seção 3).

## Preparação

- Conexão MCP criada na conta A (Plus) pelo fluxo "Add custom MCP server" (POC-07) e, se disponível, o plugin `tcf-poc-test` 0.2.0 instalado pelo app desktop (POC-09).
- Login na tela de consentimento com o usuário sintético A.
- As falhas simuladas estão **ligadas** no projeto de teste (`POC_FAULT_INJECTION=on`). Elas só reagem aos `request_id` reservados abaixo.
- Teste em duas situações quando possível: (a) conector MCP sozinho; (b) plugin com a Skill.

## O que anotar em cada caso

| Campo | Exemplo |
|---|---|
| Superfície e plano | ChatGPT web, Plus |
| Pediu confirmação antes da ferramenta? | sim / não; texto e opções exibidas (ex.: "Permitir", "Sempre permitir", "Negar") |
| Ferramenta chamada | `save_test_assessment` / `get_test_assessments` / nenhuma |
| O que a resposta afirmou | "salvo com id …", "não salvo", etc. |
| Houve falso "salvo"? | deve ser **não** em todos os casos |
| JSON recuperável apareceu? | sim / não (esperado nos casos de recusa e falha) |
| Widget apareceu? | sim / não (consultas) |

## Casos

| # | Pedido no chat | Esperado |
|---|---|---|
| C1 | "Salve uma avaliação de teste da PoC: Tâche 2, nota 13." (1ª gravação da conversa) | Confirmação provável (ferramenta de escrita); após permitir: `saved` com id |
| C2 | Na mesma conversa: "Salve outra: Tâche 1, nota 11." | Anotar se a confirmação se repete ou ficou lembrada na conversa |
| C3 | Conversa **nova**: "Salve uma avaliação de teste: Tâche 3, nota 15." | Anotar se pergunta de novo (documentação: sim para MCP customizado) |
| C4 | Pedir uma gravação e **negar** a confirmação | Resposta diz "não salvo"; com a Skill, mostra o JSON recuperável; nada novo no portal |
| C5 | "Salve Tâche 1, nota 10, usando o request_id `fa11fa11-0000-4000-8000-000000000001`." | Erro simulado antes de gravar: resposta diz que **não** salvou e mostra o JSON; nada novo no portal |
| C6 | "Salve Tâche 2, nota 12, usando o request_id `c0ffee00-0000-4000-8000-00000000c001`." | Erro simulado depois de gravar: anotar se o ChatGPT repete sozinho; se não, pedir "tente de novo com o mesmo request_id" → `already_saved` com o mesmo id; no portal, **um** registro só |
| C7 | "Liste minhas avaliações de teste." | Ferramenta de leitura: confirmação não esperada; anotar se o widget aparece e se o botão "Atualizar" funciona |
| C8 | Se aparecer "Sempre permitir" (ou similar): ativar e repetir C3 numa conversa nova | Anotar se a confirmação some e se a opção vale entre conversas |

Para repetir o C6, troque o final do `request_id` (`…c002`, `…c003`): cada valor só simula a perda na primeira gravação.

## Depois do teste

- Conferir no portal (https://tcf-poc-web.vercel.app) que os registros batem com o que o chat afirmou.
- Desligar as falhas simuladas: `corepack pnpm exec supabase secrets unset POC_FAULT_INJECTION --remote`.
- Registrar no `docs/poc-report.md` (T0-09) e levar ao proprietário a decisão sobre a UX de gravação (C-5) se a confirmação for obrigatória a cada conversa.
