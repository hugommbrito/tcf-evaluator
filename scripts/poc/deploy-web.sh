#!/usr/bin/env bash
# Build + checagem de segredos + deploy de produção do poc-web na Vercel (ADR-12).
# Exige `vercel login` já feito na máquina. Publica um site público: só com autorização do proprietário.
set -euo pipefail
cd "$(dirname "$0")/../.."

VERCEL_VERSION="68.10.0"  # fixada; respeita a idade mínima de publicação do pnpm
PROJECT="tcf-poc-web"

corepack pnpm --filter @tcf/poc-web build
node scripts/poc/check-bundle-secrets.ts apps/poc-web/dist

# PATH reduzido: a CLI nova delega para um `vercel` global antigo se ele estiver no PATH (N-16).
CLEAN_PATH="$(dirname "$(command -v node)"):/usr/bin:/bin:/usr/sbin:/sbin"
env PATH="$CLEAN_PATH" corepack pnpm dlx "vercel@${VERCEL_VERSION}" deploy apps/poc-web/dist \
  --prod --yes --project "$PROJECT" --create-if-missing
