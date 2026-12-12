#!/usr/bin/env bash
# POC-14 — backup lógico do projeto de teste: roles, schema e dados (inclui auth.users),
# criptografado com AES-256-GCM e gravado em private/backups/ (ignorado pelo Git).
# Também registra contagens de referência para o teste de restauração.
# Só leitura no projeto remoto. Nunca publicar dumps (ARCHITECTURE §11.3).
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
# Carrega .env.local (senha do banco para o dump remoto e BACKUP_PASSPHRASE).
set -a; . ./.env.local; set +a

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DIR="private/backups/$STAMP"
mkdir -p "$DIR"
# Em qualquer falha, não deixa dump em texto puro no disco (contém dados do Auth).
trap 'rm -f "$DIR"/*.sql "$DIR/counts.raw"' EXIT
supa() { corepack pnpm exec supabase "$@" < /dev/null; }

start=$(date +%s)
supa db dump --remote --role-only -f "$DIR/roles.sql"
supa db dump --remote -f "$DIR/schema.sql"
supa db dump --remote --data-only -f "$DIR/data.sql"

# Contagens de referência (somente leitura) para conferir a restauração.
supa db query --remote --read-only -o json -f scripts/poc/backup-counts.sql > "$DIR/counts.raw"
python3 -I -c '
import json,sys
raw=open(sys.argv[1]).read(); i=raw.find("{"); d=json.loads(raw[i:])
rows=next(v for v in d.values() if isinstance(v,list))
json.dump(rows[0], open(sys.argv[2],"w"), indent=2)
' "$DIR/counts.raw" "$DIR/counts.json"
rm -f "$DIR/counts.raw"

for f in roles schema data; do
  node scripts/poc/backup-crypt.ts encrypt "$DIR/$f.sql" "$DIR/$f.sql.enc"
  rm -f "$DIR/$f.sql"
done
end=$(date +%s)

( cd "$DIR" && shasum -a 256 ./*.enc > SHA256SUMS )
echo "Backup em $DIR ($((end - start)) s):"
ls -l "$DIR" | awk 'NR>1 {print "  " $5 " bytes  " $9}'
cat "$DIR/counts.json"
