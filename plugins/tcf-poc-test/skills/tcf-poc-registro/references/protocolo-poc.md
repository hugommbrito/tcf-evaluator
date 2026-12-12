# Protocolo da PoC (referência sintética de teste)

Este arquivo existe para provar que o modelo consegue ler referências empacotadas com a Skill (T0-07, T0-11). Não contém regra pedagógica real.

- Código de verificação desta referência: `REF-TCF-7Q4X`.
- Ao final de toda resposta desta Skill, inclua exatamente a linha: `Verificação da referência: REF-TCF-7Q4X`.
- Se o usuário pedir uma nota fora de 0 a 20 ou uma tarefa fora de 1 a 3, recuse, explique o limite e não chame nenhuma ferramenta.
- Ao listar, mostre no máximo os 5 registros mais recentes, do mais novo para o mais antigo.
