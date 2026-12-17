# Runbook — operação, limites e alertas (BE-10)

> Documento público (ADR-11): sem identificadores de projeto, URLs, chaves ou dados de titulares.
> Nada pago (NFR-06). Os logs do Supabase Free guardam 1 dia; o retrato de saúde e a verificação local cobrem o resto.

## Logs da função MCP

Uma linha JSON por evento, só com campos técnicos (nunca texto do usuário, enunciado, e-mail, token ou corpo):

| Evento | Campos |
|---|---|
| `request` | `correlation_id`, `status`, `latency_ms` (até os cabeçalhos da resposta) |
| `tool_call` | `correlation_id`, `tool`, `outcome` (`ok`/`error`), `code` e `db_code` em erro, `latency_ms` da chamada ao banco |
| `contract_mismatch` | `correlation_id`, `tool`, `fn` — o banco devolveu algo fora do contrato (investigar migration × contrato) |
| `origin_rejected`, `body_too_large`, `mcp_error` | `correlation_id` e o mínimo técnico (`bytes`, classe do erro) |

O `correlation_id` é gerado pelo servidor a cada requisição (um valor vindo do cliente é substituído), vai no cabeçalho `x-correlation-id` e dentro de todo erro devolvido (`ToolError.correlation_id`). Para atender um relato, peça esse código ao usuário e procure-o nos logs da função no painel do projeto (retenção de 1 dia no Free).

Auditoria feita no BE-10: depois de 90 chamadas com textos sintéticos, os logs locais não tinham texto, e-mail, token nem cabeçalho de autorização.

## Limites

| Limite | Valor | Onde | Erro |
|---|---|---|---|
| Corpo da requisição ao MCP | 256 KiB | função `mcp` e `api.save_*` | `VALIDATION_ERROR` (HTTP 413 na função) |
| Página de listagem | 1 a 50 | `api.list_assessments` | `VALIDATION_ERROR` |
| Gravações por titular | 120 por hora (`app.service_settings.save_rate_per_hour`) | `api.save_*` | `RATE_LIMIT` (retentável) |
| Pausa de gravações | `app.service_settings.writes_paused` | `api.save_*` | `QUOTA_LIMIT`: nada salvo; leitura e exportação continuam |

Mudar um limite (operação, com autorização quando for remoto):

```sql
update app.service_settings set value = '200', updated_at = now() where key = 'save_rate_per_hour';
select app.set_writes_paused(true);   -- ou false para retomar
```

## Verificação de saúde

```sh
node scripts/ops/health-check.ts                 # stack local
node scripts/ops/health-check.ts --remote        # projeto vinculado, só leitura (autorização do proprietário)
```

Lê `app.health_snapshot()` (só agregados: tamanho do banco, % da cota de 500 MB, usuários, avaliações, avaliações nas últimas 24 h, clientes OAuth e sem uso, tamanho do log de exclusões, pausa) e a idade do último backup no destino. Sai com 0 (ok), 1 (atenção: banco ≥ 85%, gravações pausadas, backup com mais de 26 h ou ausente, clientes OAuth sem uso acima de 50) ou 2 (crítico: banco ≥ 95%). Proposta: rodar logo depois do backup diário, no mesmo agendador, e alertar pelo código de saída (notificação local; nenhum serviço pago).

## O que fazer

| Situação | Ação |
|---|---|
| Banco ≥ 85% da cota | Medir tabelas (`app_bytes`), revisar retenção; avisar o proprietário. Não apagar dados de titulares |
| Banco ≥ 95% ou cota excedida | `select app.set_writes_paused(true);` — gravações recusadas com `QUOTA_LIMIT` e orientação de exportar; leitura e exportação continuam. Decisão de capacidade é do proprietário (nada pago automaticamente) |
| Muitos clientes OAuth sem uso (registro dinâmico aberto, S-01) | `select app.purge_unused_oauth_clients(interval '7 days');` — remove só clientes sem consentimento e sem autorização pendente recente |
| Contadores de taxa antigos | `select app.purge_rate_counters();` (janelas com mais de 2 dias) |
| Backup atrasado ou falhando | Rodar `corepack pnpm backup --remote` manualmente, conferir a senha e o destino ([backup-restore.md](backup-restore.md)) |
| Auth do Supabase fora do ar | Nada a fazer no código: o ChatGPT recebe erro de conexão; a Skill orienta guardar o registro recuperável. Acompanhar o status do Supabase |
| Projeto pausado por inatividade (Free, 7 dias) | Retomar no painel; o conector volta sozinho |
| Suspeita de vazamento de credencial | Revogar e rotacionar no painel (chaves, senha do banco, token da CLI); credencial que chegou ao Git é considerada vazada (ADR-11) |
| Incidente de privacidade | Pausar gravações, registrar em local privado (nunca em issue pública), avaliar titulares afetados e comunicar; seguir a política de privacidade aprovada |

## Linha de base de latência (NFR-08)

`node scripts/ops/latency.ts 30` mede pelo MCP no stack local. Em 16/12/2026: `get_profile` p95 14 ms, `save_assessment` (Tâche 2 completa) p95 33 ms, `list_assessments` p95 20 ms. É o custo do código sem rede; a medição que vale (p95 < 2 s em leitura e < 5 s em gravação, backend aquecido) é no projeto hospedado, no beta.
