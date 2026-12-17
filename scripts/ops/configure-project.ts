/**
 * Configuração do projeto hospedado pela Management API (o `config push` não gerencia o servidor
 * OAuth; N-15 da PoC). Revisado a partir do scripts/poc/configure-auth.ts da tag poc-g0, com os
 * valores do produto:
 *   - Auth: Site URL e redirects do apps/web, cadastro aberto desligado, servidor OAuth 2.1 com DCR,
 *     tela /oauth/consent, hook de audiência em app.custom_access_token_hook (ADR-14), Google se houver;
 *   - Data API: expõe só o schema `api` (ADR-19).
 * Sem `--apply`, só mostra o que mudaria (lê a configuração remota; não altera nada).
 * MUDANÇA REMOTA com `--apply`: só com autorização do proprietário.
 *
 * Uso: node scripts/ops/configure-project.ts [--apply] [--rotate-secrets] [--google]
 * Requer em .env.local: SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF, WEB_URL.
 * O login Google só entra com `--google` (e GOOGLE_OAUTH_* no .env.local): mudar a configuração do
 * Google exige aprovação específica do proprietário, então o padrão é não enviar nada dele.
 */
import { env, loadEnv } from "../lib/env.ts";

loadEnv();
const token = env("SUPABASE_ACCESS_TOKEN");
const ref = env("SUPABASE_PROJECT_REF");
const webUrl = env("WEB_URL").replace(/\/$/, "");
const apply = process.argv.includes("--apply");
const rotateSecrets = process.argv.includes("--rotate-secrets");
const manageGoogle = process.argv.includes("--google");

const api = `https://api.supabase.com/v1/projects/${ref}`;
const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };

type Section = { name: string; path: string; desired: Record<string, string | boolean> };

const auth: Section = {
  name: "Auth",
  path: "/config/auth",
  desired: {
    site_url: webUrl,
    uri_allow_list: `${webUrl}/**`,
    // Beta com convidados: só contas criadas pelo administrador (decisão do proprietário no BET-02).
    disable_signup: true,
    oauth_server_enabled: true,
    oauth_server_allow_dynamic_registration: true,
    oauth_server_authorization_path: "/oauth/consent",
    // ADR-14: a função vem da migration identity_and_consent e precisa existir antes de o hook mudar.
    hook_custom_access_token_enabled: true,
    hook_custom_access_token_uri: "pg-functions://postgres/app/custom_access_token_hook",
  },
};
const googleId = process.env["GOOGLE_OAUTH_CLIENT_ID"];
const googleSecret = process.env["GOOGLE_OAUTH_CLIENT_SECRET"];
if (manageGoogle && googleId && googleSecret) {
  auth.desired["external_google_enabled"] = true;
  auth.desired["external_google_client_id"] = googleId;
  auth.desired["external_google_secret"] = googleSecret;
}

const dataApi: Section = {
  name: "Data API",
  path: "/postgrest",
  // ADR-19: só funções do schema api; tabelas de app e GraphQL fora.
  desired: { db_schema: "api" },
};

/** Nunca imprime valores de campos secretos; a API devolve segredos mascarados (só escrita). */
const isSecret = (key: string) => key.includes("secret");
const shown = (key: string, value: unknown) =>
  isSecret(key) ? (value ? '"***"' : JSON.stringify(value)) : JSON.stringify(value);
const same = (key: string, remote: unknown, value: unknown) =>
  isSecret(key) ? Boolean(remote) && !rotateSecrets : remote === value;

async function get(path: string): Promise<Record<string, unknown>> {
  const res = await fetch(`${api}${path}`, { headers });
  if (!res.ok) throw new Error(`GET ${path}: HTTP ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

let pendingTotal = 0;
for (const section of [auth, dataApi]) {
  const before = await get(section.path);
  const changes = Object.entries(section.desired).filter(([k, v]) => !same(k, before[k], v));
  console.log(`\n[${section.name}]`);
  for (const [key, value] of Object.entries(section.desired)) {
    console.log(
      `${same(key, before[key], value) ? "=" : "~"} ${key}: ${shown(key, before[key])} -> ${shown(key, value)}`,
    );
  }
  if (!changes.length) continue;
  if (!apply) {
    pendingTotal += changes.length;
    continue;
  }
  const res = await fetch(`${api}${section.path}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify(Object.fromEntries(changes)),
  });
  if (!res.ok) throw new Error(`PATCH ${section.path}: HTTP ${res.status}`);
  const after = await get(section.path);
  const still = Object.entries(section.desired).filter(([k, v]) =>
    isSecret(k) ? !after[k] : after[k] !== v,
  );
  console.log(still.length ? `Ainda divergente: ${still.map(([k]) => k).join(", ")}` : "Aplicado.");
}
if (!apply) {
  console.log(
    pendingTotal
      ? `\n${pendingTotal} mudança(s). Rode com --apply (autorização do proprietário).`
      : "\nNada a mudar.",
  );
}
