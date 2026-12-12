#!/usr/bin/env bash
# POC-14 — teste de restauração do backup num banco LOCAL isolado (nunca no projeto remoto).
# 1. confere integridade (SHA256SUMS) e descriptografa num diretório temporário (apagado no fim);
# 2. recria o banco local com as migrations e carrega os dados do backup (inclui auth.users);
# 3. compara contagens/assinaturas com as do projeto no momento do backup, compara o schema do
#    backup com o gerado pelas migrations e confere RLS e o hook no banco restaurado;
# 4. mede o tempo e volta o banco local ao estado limpo.
# Uso: bash scripts/poc/restore-test.sh private/backups/<carimbo>
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
set -a; . ./.env.local; set +a

BACKUP="${1:?informe o diretório do backup}"
CONTAINER="supabase_db_tcf-evaluator"
TMP="private/restore-tmp/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$TMP"
trap 'rm -rf "$TMP"' EXIT
supa() { corepack pnpm exec supabase "$@" < /dev/null; }
psql_local() { docker exec -i "$CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }

start=$(date +%s)
( cd "$BACKUP" && shasum -a 256 -c SHA256SUMS >/dev/null ) && echo "integridade: SHA256SUMS ok"
for f in roles schema data; do
  node scripts/poc/backup-crypt.ts decrypt "$BACKUP/$f.sql.enc" "$TMP/$f.sql"
done
echo "descriptografia: ok (AES-256-GCM autenticado)"

# Banco local limpo, só com as migrations do repositório (Auth sobe junto e migra o schema auth).
supa db reset >/dev/null 2>&1
echo "banco local recriado pelas migrations"

# Schema: o do backup deve ser o mesmo que as migrations produzem.
supa db dump -f "$TMP/local-schema.sql" >/dev/null 2>&1
if diff -q <(grep -v '^--' "$TMP/schema.sql" | sed '/^\s*$/d') <(grep -v '^--' "$TMP/local-schema.sql" | sed '/^\s*$/d') >/dev/null; then
  echo "schema: idêntico ao gerado pelas migrations"
else
  echo "schema: DIFERENTE do gerado pelas migrations (ver diff abaixo)"
  diff <(grep -v '^--' "$TMP/schema.sql" | sed '/^\s*$/d') <(grep -v '^--' "$TMP/local-schema.sql" | sed '/^\s*$/d') | head -20 || true
fi
echo "roles no backup: $(grep -c -i '^create role' "$TMP/roles.sql" || true) CREATE ROLE (não aplicadas localmente: o cluster local já tem os papéis do Supabase)"

# Dados (com gatilhos e FKs adiados pela própria sessão de restauração).
{ echo "SET session_replication_role = replica;"; cat "$TMP/data.sql"; } | psql_local >/dev/null
echo "dados: carregados"

# Comparação com as contagens de referência do backup.
supa db query -o json -f scripts/poc/backup-counts.sql 2>/dev/null > "$TMP/local-counts.raw"
python3 -I - "$BACKUP/counts.json" "$TMP/local-counts.raw" <<'PY'
import json, sys
ref = json.load(open(sys.argv[1]))
raw = open(sys.argv[2]).read(); data = json.loads(raw[raw.find("{"):])
got = next(v for v in data.values() if isinstance(v, list))[0]
bad = [k for k in ref if ref[k] != got.get(k)]
for k in sorted(ref):
    print(f"  {'=' if ref[k] == got.get(k) else '≠'} {k}")
print("contagens e assinaturas:", "iguais ao projeto no momento do backup" if not bad else f"DIVERGENTES: {bad}")
sys.exit(1 if bad else 0)
PY

# RLS e hook no banco restaurado.
psql_local -t -A <<'SQL'
begin;
select user_id as uid from public.poc_assessments group by user_id order by user_id limit 1 \gset
select count(*) as expected from public.poc_assessments where user_id = :'uid' \gset
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'uid', 'role', 'authenticated')::text, true) \gset
select 'rls: titular vê só as próprias ' || count(*) || ' linhas de ' || :expected || ' → ' ||
       case when count(*) = :expected then 'ok' else 'FALHOU' end
from public.poc_assessments;
reset role;
select 'hook: ' || case when public.custom_access_token_hook(
  '{"claims":{"iss":"https://exemplo.supabase.co/auth/v1","aud":"authenticated","client_id":"c"}}'::jsonb
) -> 'claims' -> 'aud' @> '["https://exemplo.supabase.co/functions/v1/mcp"]'::jsonb then 'ok' else 'FALHOU' end;
rollback;
SQL

end=$(date +%s)
echo "tempo total (verificar + descriptografar + recriar + restaurar + conferir): $((end - start)) s"

supa db reset >/dev/null 2>&1
echo "banco local devolvido ao estado limpo; arquivos descriptografados apagados"
