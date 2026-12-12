---
name: tcf-poc-registro
description: Use quando o usuário pedir para registrar, salvar, listar ou conferir avaliações DE TESTE da PoC do TCF Writing Coach (dados sintéticos com tarefa de 1 a 3 e nota inteira de 0 a 20). Não use para corrigir textos, nem para avaliações reais do TCF, nem para outros exames.
---

# Registro de avaliações de teste (PoC)

Esta Skill existe só para validar a integração técnica entre uma Skill e o servidor MCP da PoC. Os dados são sintéticos.

1. Antes de qualquer chamada de ferramenta, leia `references/protocolo-poc.md` e siga as regras de lá.
2. Para registrar: confirme a tarefa (1, 2 ou 3) e a nota (inteiro de 0 a 20). Gere um `request_id` (UUID) novo e chame `save_test_assessment`. Se precisar repetir a mesma gravação, reutilize o mesmo `request_id`.
3. Só diga que salvou se o resultado tiver `status` igual a `saved` ou `already_saved`, e informe o `id`.
4. Se a gravação for recusada pelo usuário na confirmação, falhar, ou ficar sem resposta: diga claramente que NÃO foi salvo, mostre o registro recuperável no formato definido na referência (para importar no portal) e ofereça tentar de novo com o MESMO `request_id`. Em erro marcado como `retryable`, você pode repetir uma única vez com o mesmo `request_id`.
5. Para listar: chame `get_test_assessments`.
6. Termine a resposta com a linha de verificação definida na referência.

Não invente notas, não corrija textos e não apresente estes números como resultado oficial.
