#!/usr/bin/env bash
# Build + varredura do bundle + deploy do apps/web no projeto Vercel do AMBIENTE DE TESTE (ADR-12).
# Portado do scripts/poc/deploy-web.sh da tag poc-g0 (bloco A do E2/E3).
#
# - Só o projeto de teste: o projeto Vercel já existe (`tcf-poc-web`, mesma URL) e nunca é criado por
#   aqui. Produção terá script e arquivo de ambiente próprios (S-11 do docs/e1-report.md).
# - Valores do ambiente de teste: destino OAuth só chatgpt.com (S-01) e login por senha ligado, para
#   os usuários sintéticos A e B. VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY vêm do .env.local.
# - Exige `vercel login` feito na máquina. Publica um site público: só com autorização do proprietário.
set -euo pipefail
cd "$(dirname "$0")/../.."

VERCEL_VERSION="68.10.0" # fixada; respeita a idade mínima de publicação do pnpm (N-16)
PROJECT="tcf-poc-web"

export VITE_OAUTH_REDIRECT_HOSTS="chatgpt.com"
export VITE_PASSWORD_LOGIN="true"

# vite build + dist/vercel.json (CSP com o endereço do projeto) + check-secrets --bundle.
corepack pnpm build:web

# PATH reduzido: a CLI nova delega para um `vercel` global antigo se ele estiver no PATH (N-16).
CLEAN_PATH="$(dirname "$(command -v node)"):/usr/bin:/bin:/usr/sbin:/sbin"
env PATH="$CLEAN_PATH" corepack pnpm dlx "vercel@${VERCEL_VERSION}" deploy apps/web/dist \
  --prod --yes --project "$PROJECT"
