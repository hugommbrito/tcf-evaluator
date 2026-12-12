#!/usr/bin/env bash
# POC-09 — instala (ou remove) o pacote de teste tcf-poc-test no marketplace PESSOAL do ChatGPT
# desktop, conforme a documentação "Package your plugin":
#   plugin em ~/.codex/plugins/tcf-poc-test; catálogo em ~/.agents/plugins/marketplace.json
#   (source.path relativo à raiz do marketplace, que é a pasta home).
# Preserva outras entradas do catálogo. Depois: reiniciar o app desktop e instalar pelo
# Plugins Directory. Uso: bash scripts/poc/install-test-plugin.sh [--uninstall]
set -euo pipefail
cd "$(dirname "$0")/../.."

NAME="tcf-poc-test"
DEST="$HOME/.codex/plugins/$NAME"
MARKETPLACE="$HOME/.agents/plugins/marketplace.json"

if [[ "${1:-}" == "--uninstall" ]]; then
  rm -rf "$DEST"
  if [[ -f "$MARKETPLACE" ]]; then
    python3 -I - "$MARKETPLACE" "$NAME" <<'PY'
import json, sys
path, name = sys.argv[1], sys.argv[2]
data = json.load(open(path))
data["plugins"] = [p for p in data.get("plugins", []) if p.get("name") != name]
json.dump(data, open(path, "w"), indent=2, ensure_ascii=False)
PY
  fi
  echo "removido: $DEST e a entrada '$NAME' do marketplace pessoal"
  exit 0
fi

node scripts/poc/build-test-plugin.ts >/dev/null
mkdir -p "$(dirname "$DEST")" "$(dirname "$MARKETPLACE")"
rm -rf "$DEST"
cp -R "private/plugins/$NAME" "$DEST"

python3 -I - "$MARKETPLACE" "$NAME" <<'PY'
import json, os, sys
path, name = sys.argv[1], sys.argv[2]
data = json.load(open(path)) if os.path.exists(path) else {
    "name": "pessoal-local",
    "interface": {"displayName": "Plugins locais"},
    "plugins": [],
}
entry = {
    "name": name,
    "source": {"source": "local", "path": f"./.codex/plugins/{name}"},
    "policy": {"installation": "AVAILABLE", "authentication": "ON_INSTALL"},
    "category": "Education & Research",
}
data["plugins"] = [p for p in data.get("plugins", []) if p.get("name") != name] + [entry]
json.dump(data, open(path, "w"), indent=2, ensure_ascii=False)
print(f"marketplace: {path} ({len(data['plugins'])} plugin(s))")
PY
echo "instalado em: $DEST"
echo "próximo passo: reinicie o app desktop do ChatGPT e instale '$NAME' pelo Plugins Directory"
