# plugin/ — fontes das Skills do produto

> **Situação: versão redistribuível pendente de revisão do proprietário. Não distribuir.**
> O plugin definitivo (manifesto, `mcp.json`, ícones, versão `1.0.0-beta.1`) nasce no E6 (BET-01). Aqui ficam só as fontes das Skills, validadas a cada `pnpm check` (`scripts/plugin/skills.test.ts`). Pacotes de **teste** são montados fora do Git, em `private/plugins`.

| Skill | O que é | Origem |
|---|---|---|
| `skills/tcf-ee-corrector` | Corrector de Expression écrite (sete seções, modos individual e completo) | Corpo idêntico às instruções originais do proprietário (`docs/tcf-ee-corrector-instructions.md`), seção de integração e metodologia derivada da baseline privada (COR-01) |
| `skills/tcf-progress-tracker` | Histórico, progresso, revisões, erros, meta e exclusão, só com os dados do serviço (não corrige textos) | Texto próprio do produto (TRK-01); tabela de ferramentas conferida contra o servidor MCP |

Regras de conteúdo (ADR-13, `docs/poc-matriz-direitos.md`): nenhum PDF ou página oficial; fatos oficiais em paráfrase com página, endereço e data; nada copiado da FEI; do CECR, só paráfrase com atribuição (extratos literais só dentro da licença: até 500 palavras, sem fim comercial, « © Conseil de l'Europe, 2021 »); tabela do IRCC com fonte e aviso de reprodução.

`test-package/` tem os modelos do pacote de **teste** (manifesto `tcf-writing-coach-test`, `mcp.json` com `{{MCP_URL}}`, ícones próprios sem a marca TCF®). `node scripts/plugin/build-test-package.ts` monta o pacote em `private/plugins` com o endereço do projeto de teste e valida; o CI valida os mesmos modelos com um endereço falso (`scripts/plugin/package.test.ts`).

Mudou o texto da metodologia? Crie uma versão nova (`Versão da metodologia` no cabeçalho) e uma migration com o SHA-256 do arquivo: as versões gravadas no banco são imutáveis.
