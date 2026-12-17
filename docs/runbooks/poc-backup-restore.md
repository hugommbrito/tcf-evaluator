# Runbook — backup e restauração do projeto de teste (PoC, POC-14)

> **Histórico (E0):** os scripts e comandos citados aqui saíram da árvore no BE-01 e estão na tag `poc-g0` (`git checkout poc-g0`). Registro mantido como evidência da PoC.

> Escopo: projeto Supabase Free de **teste** da PoC, só com dados sintéticos. Caminho preliminar; o procedimento de produção é definido no BE-09.
> Documento público (ADR-11): sem identificadores do projeto, URLs, chaves ou senhas.

## O que o backup cobre

`bash scripts/poc/backup.sh` gera, em `private/backups/<carimbo UTC>/` (ignorado pelo Git):

| Arquivo | Conteúdo |
|---|---|
| `roles.sql.enc` | Papéis criados no cluster (na PoC: nenhum além dos do Supabase) |
| `schema.sql.enc` | Schema dos schemas de aplicação (o dump do Supabase exclui `auth` e `storage`) |
| `data.sql.enc` | Dados, **inclusive** `auth.users`, identidades, sessões, refresh tokens e clientes OAuth |
| `counts.json` | Contagens e assinaturas (md5) de referência, sem dados pessoais |
| `SHA256SUMS` | Integridade dos arquivos criptografados |

Criptografia: AES-256-GCM (detecta adulteração) com chave derivada por scrypt de `BACKUP_PASSPHRASE`. Se o script falhar no meio, os dumps em texto puro são apagados. O dump de dados contém refresh tokens e hashes de senha: trate como segredo.

## O que o backup NÃO cobre (refazer a partir do repositório e do `.env.local`)

| Item | Como recuperar |
|---|---|
| Config do Auth (servidor OAuth, DCR, Site URL, cadastro fechado, Google, hook de token) | `corepack pnpm poc:configure-auth --apply` |
| Chaves de API e chaves de assinatura JWT | Um projeto novo gera chaves novas: tokens antigos deixam de valer, usuários entram de novo e o ChatGPT precisa reconectar |
| Edge Function `mcp` | `supabase functions deploy mcp --remote --no-verify-jwt` |
| Tela de consentimento (Vercel) | Atualizar `VITE_SUPABASE_*` no `.env.local` e `corepack pnpm poc:deploy-web` |
| Conector no ChatGPT | Se o projeto mudar, a URL do MCP muda: recriar o conector |

## Teste de restauração (local, isolado)

```sh
corepack pnpm exec supabase start   # stack local (Docker)
bash scripts/poc/restore-test.sh private/backups/<carimbo>
```

O script confere `SHA256SUMS`, descriptografa num diretório temporário (apagado no fim), recria o banco local pelas migrations, carrega os dados com `session_replication_role = replica`, compara contagens e assinaturas com `counts.json`, compara o schema do backup com o das migrations e confere RLS e o hook no banco restaurado. No fim, devolve o banco local ao estado limpo.

**Resultado em 12/12/2026:** backup em 17 s (37 KB de dados criptografados); restauração e conferência em 50 s; contagens e assinaturas de `poc_assessments` e `auth.users` idênticas; RLS e hook funcionando. O schema difere só em privilégios padrão (N-21 do relatório). Números de uma base sintética mínima: não representam RPO/RTO reais.

## Restaurar num projeto hospedado novo (procedimento, ainda não executado)

1. Criar o projeto (mesma região), `supabase link`, `supabase db push --remote` (schema pelas migrations).
2. Carregar `data.sql` descriptografado com `SET session_replication_role = replica;` via `psql` na connection string do projeto.
3. Reaplicar a config do Auth, fazer o deploy da função, atualizar e publicar o poc-web, recriar o conector no ChatGPT.
4. Rodar `poc:oauth-flow`, `poc:mcp-smoke`, `poc:isolation` e `supabase test db --remote`.

Exclusões feitas depois do backup precisariam ser reaplicadas após o passo 2; a PoC não tem exclusão, então isso fica para o BE-08/BE-09.

## Pendências para produção (BE-09)

- Agendamento automático num executor privado (fora dos logs públicos do GitHub Actions; ARCHITECTURE §11.3), com alerta de falha.
- Senha do backup guardada separada do destino do backup; destino externo com cópia independente; retenção de 30 dias com expurgo.
- Teste de restauração periódico num projeto hospedado isolado, medindo RPO/RTO com volume real.
