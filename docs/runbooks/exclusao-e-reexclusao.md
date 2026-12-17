# Runbook — exclusão de dados, desconexão e reexclusão depois de restore (BE-08)

> Documento público (ADR-11): sem identificadores de projeto, URLs, chaves ou dados de titulares.
> Vale para o projeto de teste agora e para a produção quando ela for autorizada. Política de retenção proposta (a aprovar no BE-11): dados ativos enquanto a conta existir; backups e log de exclusões por 30 dias.

## O que o titular faz sozinho

| Ação | Onde | Efeito |
|---|---|---|
| Excluir uma avaliação | ChatGPT (`delete_assessment`, com confirmação explícita) ou portal (E3) | Apaga a avaliação e seus erros. O texto da versão continua. Resultado global que usava a avaliação é apagado junto. O recibo da gravação também sai, para uma retentativa antiga não responder "já salvo" |
| Excluir uma produção | ChatGPT (`delete_production`) ou portal (E3) | Apaga todas as versões, avaliações, erros e os resultados globais que dependiam delas |
| Revogar armazenamento | ChatGPT (`revoke_consent`) ou página da conta | Novas gravações passam a ser recusadas (`CONSENT_REQUIRED`); os dados existentes continuam até o titular excluí-los |
| Desconectar o ChatGPT | Página da conta → Aplicativos conectados → Desconectar | Revoga a autorização OAuth; o cliente não renova mais o token (o token de acesso vigente expira em até 1 h e não grava sem consentimento) |
| Exportar | Página da conta → Exportar meus dados (JSON) | Cópia completa (perfil, histórico de consentimentos, avaliações com textos, resultados globais) gerada no navegador |
| Excluir a conta | Página da conta, digitando `EXCLUIR MINHA CONTA` | Apaga o usuário do Auth e, em cascata, todos os dados, sessões, refresh tokens e autorizações OAuth. **Não** é possível pelo ChatGPT (ADR-19) |

O que **não** é apagado por aqui: o histórico das conversas no ChatGPT (é da OpenAI e do titular) e os backups ainda dentro da retenção (expiram em até 30 dias; ver abaixo).

## Log de exclusões (`app.deletion_log`)

Cada exclusão feita pelo titular grava uma linha com titular, escopo (`assessment`, `production`, `exam_assessment`, `account`), id do alvo e data. Sem conteúdo. Serve só para reaplicar exclusões num banco restaurado de backup. Nenhum titular lê o log; só a operação (papel `postgres` / service role).

Expurgo depois da retenção dos backups (rodar junto com a rotina de backup, BE-09):

```sql
select app.purge_deletion_log(interval '30 days');
```

## Reexclusão depois de um restore

Um backup restaurado traz de volta o que foi excluído depois do snapshot. Antes de reabrir o serviço:

1. No banco **em uso antes do incidente** (se ainda acessível) ou no último backup posterior ao snapshot restaurado, exporte as linhas do log com `deleted_at` maior ou igual à data do snapshot:
   ```sql
   copy (select user_id, scope, target_id, deleted_at from app.deletion_log where deleted_at >= '<data do snapshot>') to stdout with csv;
   ```
2. No banco restaurado, importe essas linhas em `app.deletion_log` (o `id` é gerado).
3. Reaplique:
   ```sql
   select app.reapply_deletions('<data do snapshot>');
   ```
   A função é idempotente: contas, produções, avaliações e resultados globais excluídos saem de novo, com os resultados globais dependentes e os recibos.
4. Confira com o teste-guarda e as contagens do runbook de backup (BE-09) e registre no relatório de incidente.

Se o log posterior ao snapshot não estiver disponível (perda total), registre no incidente que exclusões feitas nesse intervalo podem ter voltado e avise os titulares afetados quando identificáveis.

## Testes

- `supabase/tests/database/deletion.test.sql`: exclusões com resultado global dependente, recibos, exportação, conta pela sessão própria e recusada para o cliente OAuth, log, reaplicação num restore simulado e expurgo.
- `tests/integration/deletion.test.ts`: o mesmo pelo MCP, pela Data API e pelo Auth, incluindo desconexão do aplicativo (refresh recusado) e token de acesso de conta excluída sem conseguir gravar.
