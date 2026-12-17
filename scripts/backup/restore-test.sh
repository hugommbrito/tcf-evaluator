#!/usr/bin/env bash
# BE-09 — teste de restauração num banco LOCAL isolado (nunca no projeto hospedado):
#   1. confere SHA256SUMS e descriptografa num diretório temporário (apagado no fim);
#   2. recria o banco local pelas migrations, sem seed;
#   3. carrega os dados do backup (inclui auth.users, identidades e autorizações OAuth);
#   4. compara contagens e assinaturas com as do momento do backup;
#   5. roda a bateria pgTAP inteira sobre o banco restaurado (RLS, privilégios, hook, funções);
#   6. mede o tempo (base do RTO do procedimento) e devolve o banco local ao estado limpo.
# A reaplicação de exclusões feitas depois do snapshot segue o runbook docs/runbooks/exclusao-e-reexclusao.md.
# Uso: bash scripts/backup/restore-test.sh <diretório do backup>
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
if [[ -f .env.local ]]; then set -a; . ./.env.local; set +a; fi

BACKUP="${1:?informe o diretório do backup}"
CONTAINER="supabase_db_tcf-evaluator"
TMP="private/restore-tmp/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$TMP"
trap 'rm -rf "$TMP"' EXIT
supa() { node_modules/.bin/supabase "$@" --agent no < /dev/null; }
psql_local() { docker exec -i "$CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }

start=$(date +%s)
( cd "$BACKUP" && shasum -a 256 -c SHA256SUMS >/dev/null ) && echo "integridade: SHA256SUMS ok"
for f in roles schema data; do
  node scripts/backup/crypt.ts decrypt "$BACKUP/$f.sql.enc" "$TMP/$f.sql"
done
echo "descriptografia: ok (AES-256-GCM autenticado)"

supa db reset --no-seed >/dev/null 2>&1
echo "banco local recriado pelas migrations (sem seed)"

# Linhas que as migrations já gravam (configuração, metodologias de release) dariam chave duplicada:
# esvazia as tabelas de app antes, e o backup prevalece. Gatilhos e FKs adiados pela sessão.
{
  echo "SET session_replication_role = replica;"
  echo "DO \$\$ DECLARE r record; BEGIN FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'app' LOOP EXECUTE format('truncate table app.%I cascade', r.tablename); END LOOP; END \$\$;"
  cat "$TMP/data.sql"
} | psql_local >/dev/null
echo "dados: carregados"

supa db query --read-only -o json -f scripts/backup/counts.sql 2>/dev/null > "$TMP/counts.raw"
python3 -I - "$BACKUP/counts.json" "$TMP/counts.raw" <<'PY'
import json, sys
def first_row(raw):
    import json
    start = min(i for i in (raw.find("["), raw.find("{")) if i >= 0)
    value, _ = json.JSONDecoder().raw_decode(raw[start:])
    if isinstance(value, dict):
        value = next(v for v in value.values() if isinstance(v, list))
    return value[0]
ref = json.load(open(sys.argv[1]))
got = first_row(open(sys.argv[2]).read())["counts"]
if isinstance(got, str):
    got = json.loads(got)
bad = [k for k in ref if ref[k] != got.get(k)]
for k in sorted(ref):
    print(f"  {'=' if ref[k] == got.get(k) else '≠'} {k}")
print("contagens e assinaturas:", "iguais ao momento do backup" if not bad else f"DIVERGENTES: {bad}")
sys.exit(1 if bad else 0)
PY

if node_modules/.bin/supabase test db --agent no < /dev/null > "$TMP/pgtap.log" 2>&1; then
  echo "pgTAP no banco restaurado: $(grep -E '^Files=' "$TMP/pgtap.log" | sed 's/,  .*//')"
else
  echo "pgTAP no banco restaurado: FALHOU"; grep -E 'not ok|Failed' "$TMP/pgtap.log" | head -20; exit 1
fi

end=$(date +%s)
echo "tempo total (conferir + descriptografar + recriar + restaurar + verificar): $((end - start)) s"

supa db reset >/dev/null 2>&1
echo "banco local devolvido ao estado limpo (migrations + seed); arquivos descriptografados apagados"
