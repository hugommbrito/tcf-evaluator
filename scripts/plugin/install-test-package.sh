#!/usr/bin/env bash
# Instala (ou remove) o pacote de TESTE tcf-writing-coach-test no marketplace PESSOAL do app desktop do
# ChatGPT, como no POC-09 (scripts/poc/install-test-plugin.sh da tag poc-g0):
#   plugin em ~/.codex/plugins/tcf-writing-coach-test; catálogo em ~/.agents/plugins/marketplace.json
#   (source.path relativo à pasta home). Preserva as outras entradas do catálogo.
#
# QUEM RODA É O PROPRIETÁRIO, na própria máquina (o agente não instala nada no ChatGPT dele).
# Depois: fechar e reabrir o app desktop e instalar pelo Plugins Directory → "Plugins locais".
#
# Uso: bash scripts/plugin/install-test-package.sh [--uninstall] [--remove-poc]
#   --remove-poc  também remove o pacote antigo da PoC (tcf-poc-test), como previsto no destino da PoC.
set -euo pipefail
cd "$(dirname "$0")/../.."

NAME="tcf-writing-coach-test"
PLUGINS="$HOME/.codex/plugins"
MARKETPLACE="$HOME/.agents/plugins/marketplace.json"

remove_entry() {
  local name="$1"
  rm -rf "${PLUGINS:?}/$name"
  if [[ -f "$MARKETPLACE" ]]; then
    python3 -I - "$MARKETPLACE" "$name" <<'PY'
import json, sys
path, name = sys.argv[1], sys.argv[2]
data = json.load(open(path))
data["plugins"] = [p for p in data.get("plugins", []) if p.get("name") != name]
json.dump(data, open(path, "w"), indent=2, ensure_ascii=False)
PY
  fi
  echo "removido: $name"
}

for arg in "$@"; do
  [[ "$arg" == "--remove-poc" ]] && remove_entry "tcf-poc-test"
done
if [[ " $* " == *" --uninstall "* ]]; then
  remove_entry "$NAME"
  exit 0
fi

node scripts/plugin/build-test-package.ts >/dev/null
mkdir -p "$PLUGINS" "$(dirname "$MARKETPLACE")"
rm -rf "${PLUGINS:?}/$NAME"
cp -R "private/plugins/$NAME" "$PLUGINS/$NAME"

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
echo "instalado em: $PLUGINS/$NAME"
echo "próximo passo: feche e reabra o app desktop do ChatGPT e instale '$NAME' pelo Plugins Directory"
