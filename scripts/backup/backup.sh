#!/usr/bin/env bash
# BE-09 — backup lógico criptografado: roles, schema e dados (inclui auth.users, identidades e
# autorizações OAuth), AES-256-GCM, SHA256SUMS e contagens de referência. Retenção por idade.
#
# Uso:
#   bash scripts/backup/backup.sh [--remote] [--dest <dir>] [--retention-days <n>]
#     sem --remote: banco LOCAL (teste do procedimento)
#     --remote: projeto vinculado (só leitura; exige autorização do proprietário e a senha do banco)
#     --dest: diretório de destino (padrão private/backups, ignorado pelo Git)
#     --retention-days: apaga backups mais antigos que n dias no destino (padrão 30, NFR-05)
# Requer BACKUP_PASSPHRASE no ambiente ou no .env.local. Nunca publicar dumps (ARCHITECTURE §11.3).
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077

TARGET=()
DEST="private/backups"
RETENTION_DAYS=30
while [[ $# -gt 0 ]]; do
  case "$1" in
    --remote) TARGET=(--remote); shift ;;
    --dest) DEST="$2"; shift 2 ;;
    --retention-days) RETENTION_DAYS="$2"; shift 2 ;;
    *) echo "argumento desconhecido: $1" >&2; exit 2 ;;
  esac
done
if [[ -f .env.local ]]; then set -a; . ./.env.local; set +a; fi
: "${BACKUP_PASSPHRASE:?defina BACKUP_PASSPHRASE (ambiente ou .env.local)}"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DIR="$DEST/$STAMP"
mkdir -p "$DIR"
# Em qualquer falha, não deixa dump em texto puro no disco (contém hashes de senha e tokens do Auth).
trap 'rm -f "$DIR"/*.sql "$DIR/counts.raw"' EXIT
supa() { corepack pnpm exec supabase "$@" --agent no < /dev/null; }

start=$(date +%s)
supa db dump ${TARGET[@]+"${TARGET[@]}"} --role-only -f "$DIR/roles.sql" >/dev/null 2>&1
supa db dump ${TARGET[@]+"${TARGET[@]}"} -f "$DIR/schema.sql" >/dev/null 2>&1
# Dados só de auth (usuários, identidades, sessões, autorizações OAuth) e app; Storage não é usado.
supa db dump ${TARGET[@]+"${TARGET[@]}"} --data-only --use-copy --schema auth,app -f "$DIR/data.sql" >/dev/null 2>&1

supa db query ${TARGET[@]+"${TARGET[@]}"} --read-only -o json -f scripts/backup/counts.sql > "$DIR/counts.raw" 2>/dev/null
python3 -I - "$DIR/counts.raw" "$DIR/counts.json" <<'PY2'
import json, sys
def first_row(raw):
    import json
    start = min(i for i in (raw.find("["), raw.find("{")) if i >= 0)
    value, _ = json.JSONDecoder().raw_decode(raw[start:])
    if isinstance(value, dict):
        value = next(v for v in value.values() if isinstance(v, list))
    return value[0]
json.dump(first_row(open(sys.argv[1]).read()), open(sys.argv[2], "w"), indent=2, sort_keys=True)
PY2
rm -f "$DIR/counts.raw"

for f in roles schema data; do
  node scripts/backup/crypt.ts encrypt "$DIR/$f.sql" "$DIR/$f.sql.enc"
  rm -f "$DIR/$f.sql"
done
( cd "$DIR" && shasum -a 256 ./*.enc > SHA256SUMS )
end=$(date +%s)
printf '{"target":"%s","created_at":"%s","seconds":%d}\n' "${TARGET[*]:-local}" "$STAMP" "$((end - start))" > "$DIR/meta.json"

# Retenção: apaga backups (diretórios com carimbo) mais antigos que o limite.
removed=0
while IFS= read -r old; do
  rm -rf "$old"; removed=$((removed + 1))
done < <(find "$DEST" -mindepth 1 -maxdepth 1 -type d -name '20*Z' -mtime "+$RETENTION_DAYS")

echo "backup: $DIR ($((end - start)) s; retenção ${RETENTION_DAYS} d: $removed antigo(s) removido(s))"
ls -l "$DIR" | awk 'NR>1 {print "  " $5 " bytes  " $9}'
