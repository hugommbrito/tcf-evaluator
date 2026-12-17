# Runbook — backup e restauração (BE-09)

> Documento público (ADR-11): sem identificadores de projeto, URLs, chaves ou senhas.
> Substitui, para o produto, o runbook da PoC ([poc-backup-restore.md](poc-backup-restore.md)). Metas de planejamento (NFR-03): RPO ≤ 24 h, RTO ≤ 48 h, retenção de 30 dias, sem SLA nem promessa de perda zero.

## O que o backup cobre

`corepack pnpm backup [--remote]` gera, em `private/backups/<carimbo UTC>/` (ignorado pelo Git) ou no `--dest` informado:

| Arquivo | Conteúdo |
|---|---|
| `roles.sql.enc` | Papéis criados no cluster |
| `schema.sql.enc` | Schema dos schemas de aplicação (conferência; a restauração usa as migrations do repositório) |
| `data.sql.enc` | Dados de `auth` (usuários, identidades, sessões, refresh tokens, clientes e autorizações OAuth), de `app` (perfis, consentimentos, produções, versões, avaliações, erros, resultados globais, recibos, log de exclusões) e de `public` (vazio no produto; no estado da PoC, os registros de teste). Storage não é usado |
| `counts.json` | Contagens das tabelas que existirem em `app` e `public` e das tabelas de identidade do `auth`, mais assinaturas (md5 de ids e hashes de conteúdo), sem dados pessoais. O mesmo arquivo serve ao projeto antes e depois da transição |
| `meta.json` | Alvo, carimbo e duração |
| `SHA256SUMS` | Integridade dos arquivos criptografados |

Criptografia: AES-256-GCM com chave derivada por scrypt de `BACKUP_PASSPHRASE` (ambiente ou `.env.local`). Se o script falhar no meio, os dumps em texto puro são apagados. O dump de dados contém hashes de senha e tokens do Auth: trate como segredo. Retenção: `--retention-days` (padrão 30) apaga backups mais antigos no destino. Em falha, o script diz o passo, mostra o erro da CLI redigido (sem ref, host ou credenciais) e apaga o diretório incompleto: um backup pela metade nunca fica parecendo válido.

Um backup do **estado da PoC** (passo 0 da transição) só restaura com as migrations da tag `poc-g0`; o `backup:restore-test` usa as migrations do produto.

## O que o backup NÃO cobre (refazer a partir do repositório)

| Item | Como recuperar |
|---|---|
| Schema, políticas, funções, hook | Migrations do repositório (`supabase db push`) |
| Config do Auth (servidor OAuth, DCR, Site URL, redirects, Google, hook `app.custom_access_token_hook`, cadastro) | Management API, como no POC-04 (script a portar na transição; a da PoC está na tag `poc-g0`) |
| Data API expondo só o schema `api` | Configuração da Data API do projeto |
| Chaves de API e de assinatura JWT | Um projeto novo gera chaves novas: tokens antigos deixam de valer, usuários entram de novo e o ChatGPT reconecta |
| Função `mcp` | `supabase functions deploy mcp --no-verify-jwt` |
| `apps/web` | `corepack pnpm build:web` e publicação (com autorização) |

## Teste de restauração (local, isolado)

```sh
corepack pnpm exec supabase start -x realtime,storage-api,imgproxy,mailpit,studio,logflare,vector,supavisor
corepack pnpm backup:restore-test private/backups/<carimbo>
```

Confere `SHA256SUMS`, descriptografa num diretório temporário (apagado no fim), recria o banco local pelas migrations sem seed, carrega os dados com `session_replication_role = replica`, compara contagens e assinaturas com `counts.json`, roda a bateria pgTAP inteira no banco restaurado (RLS, privilégios padrão, hook de audiência, funções da API, exclusão e reaplicação) e devolve o banco local ao estado limpo. O CI repete o ciclo completo a cada push com dados sintéticos (popular → backup → restaurar).

**Medido em 16/12/2026 (stack local, dados sintéticos de 2 usuários e 4 avaliações):** backup em 7 s; restauração e verificação em 14 s; 21 contagens e assinaturas idênticas; pgTAP 194/194 no restaurado. Números de uma base mínima: não representam RPO/RTO reais.

## Reexclusão

Exclusões feitas depois do snapshot voltam com o restore. Antes de reabrir o serviço, siga [exclusao-e-reexclusao.md](exclusao-e-reexclusao.md) (`app.reapply_deletions`).

## Restaurar num projeto hospedado (procedimento, ainda não executado)

1. Ter um projeto disponível: o Free permite 2 projetos ativos por conta, então criar um projeto isolado pode exigir pausar outro (decisão do proprietário).
2. Aplicar as migrations, carregar `data.sql` descriptografado com `SET session_replication_role = replica;` pela connection string, reaplicar a config do Auth e da Data API, publicar a função e o site.
3. Reaplicar exclusões, rodar `supabase test db --remote` e os testes de integração adaptados ao endereço do projeto, conferir `counts.json`.

## Agendamento e destino externo (pendente: decisão do proprietário)

Proposta, mantendo o backup fora dos logs públicos do GitHub Actions (ARCHITECTURE §11.3):

- **Executor:** tarefa diária (`launchd`) na máquina do proprietário rodando `corepack pnpm backup --remote --dest <pasta externa>`.
- **Senha:** `BACKUP_PASSPHRASE` no gerenciador de senhas do proprietário, injetada só na execução (sem ficar no `.env.local` em produção) e guardada separada do destino.
- **Destino:** pasta fora do repositório com cópia independente (ex.: disco externo ou nuvem pessoal), retenção de 30 dias pelo próprio script.
- **Falha:** o script sai com código diferente de zero; a tarefa registra o resultado e a verificação de saúde (BE-10) acusa backup com mais de 26 h.
- **Expurgo:** `app.purge_deletion_log(interval '30 days')` junto com a rotina (mudança remota, com autorização).
