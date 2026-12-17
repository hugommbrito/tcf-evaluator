#!/usr/bin/env bash
# BE-09 — backup lógico criptografado: roles, schema e dados de auth (usuários, identidades, sessões,
# autorizações OAuth), app e public, AES-256-GCM, SHA256SUMS e contagens de referência. Retenção por idade.
#
# Uso:
#   bash scripts/backup/backup.sh [--remote] [--dest <dir>] [--retention-days <n>]
#     sem --remote: banco LOCAL (teste do procedimento)
#     --remote: projeto vinculado (só leitura; exige autorização do proprietário e a senha do banco)
#     --dest: diretório de destino (padrão private/backups, ignorado pelo Git)
#     --retention-days: apaga backups mais antigos que n dias no destino (padrão 30, NFR-05)
# Requer BACKUP_PASSPHRASE no ambiente ou no .env.local. Nunca publicar dumps (ARCHITECTURE §11.3).
# Em falha: diz o passo, mostra o erro da CLI redigido (sem ref, host ou credenciais) e apaga o
# diretório incompleto, para nenhum backup pela metade parecer válido.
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
STEPLOG="$DIR/.passo.log"
mkdir -p "$DIR"
# Em qualquer saída, não deixa dump em texto puro no disco (contém hashes de senha e tokens do Auth).
trap 'rm -f "$DIR"/*.sql "$DIR/counts.raw" "$STEPLOG"' EXIT

redact() {
  local ref="${SUPABASE_PROJECT_REF:-sem-ref-configurado}"
  sed -E -e "s/${ref}/<ref>/g" -e 's#://[^@/ ]*@#://<credenciais>@#g' \
    -e 's/[a-z0-9-]+\.pooler\.supabase\.com/<pooler>/g' -e 's/db\.[a-z0-9]+\.supabase\.co/<host>/g'
}
fail() {
  echo "backup: FALHOU no passo \"$1\"; nada foi guardado." >&2
  if [[ -f "$STEPLOG" ]]; then tail -5 "$STEPLOG" | redact | cut -c1-400 >&2; fi
  rm -rf "$DIR"
  exit 1
}
supa() { node_modules/.bin/supabase "$@" --agent no < /dev/null; }
step() { local label="$1"; shift; "$@" > /dev/null 2> "$STEPLOG" || fail "$label"; }

start=$(date +%s)
step "dump dos papéis" supa db dump ${TARGET[@]+"${TARGET[@]}"} --role-only -f "$DIR/roles.sql"
step "dump do schema" supa db dump ${TARGET[@]+"${TARGET[@]}"} -f "$DIR/schema.sql"
# Dados de auth, app e public (no estado da PoC, os registros de teste estão em public). Storage não é usado.
step "dump dos dados" supa db dump ${TARGET[@]+"${TARGET[@]}"} --data-only --use-copy --schema auth,app,public -f "$DIR/data.sql"

supa db query ${TARGET[@]+"${TARGET[@]}"} --read-only -o json -f scripts/backup/counts.sql \
  > "$DIR/counts.raw" 2> "$STEPLOG" || fail "contagens de referência"
python3 -I - "$DIR/counts.raw" "$DIR/counts.json" <<'PY' || fail "leitura das contagens"
import json, sys
raw = open(sys.argv[1]).read()
start = min(i for i in (raw.find("["), raw.find("{")) if i >= 0)
value, _ = json.JSONDecoder().raw_decode(raw[start:])
if isinstance(value, dict):
    value = next(v for v in value.values() if isinstance(v, list))
counts = value[0]["counts"]
if isinstance(counts, str):
    counts = json.loads(counts)
json.dump(counts, open(sys.argv[2], "w"), indent=2, sort_keys=True)
PY
rm -f "$DIR/counts.raw"

for f in roles schema data; do
  step "criptografia de $f" node scripts/backup/crypt.ts encrypt "$DIR/$f.sql" "$DIR/$f.sql.enc"
  rm -f "$DIR/$f.sql"
done
( cd "$DIR" && shasum -a 256 ./*.enc > SHA256SUMS ) || fail "SHA256SUMS"
end=$(date +%s)
printf '{"target":"%s","created_at":"%s","seconds":%d}\n' "${TARGET[*]:-local}" "$STAMP" "$((end - start))" > "$DIR/meta.json"

# Retenção: apaga backups (diretórios com carimbo) mais antigos que o limite.
removed=0
while IFS= read -r old; do
  rm -rf "$old"; removed=$((removed + 1))
done < <(find "$DEST" -mindepth 1 -maxdepth 1 -type d -name '20*Z' -mtime "+$RETENTION_DAYS")

echo "backup: $DIR ($((end - start)) s; retenção ${RETENTION_DAYS} d: $removed antigo(s) removido(s))"
ls -l "$DIR" | awk 'NR>1 {print "  " $5 " bytes  " $9}'
