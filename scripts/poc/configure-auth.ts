/**
 * Configura o Auth do projeto de teste via Management API (o `config push` não gerencia o
 * servidor OAuth — N-15). Sem `--apply`, só mostra o que mudaria.
 *
 * Uso: node scripts/poc/configure-auth.ts [--apply] [--rotate-secrets]
 * Requer em .env.local: SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF; opcional POC_WEB_URL.
 */
import { env, loadEnv } from "./lib.ts";

loadEnv();
const token = env("SUPABASE_ACCESS_TOKEN");
const ref = env("SUPABASE_PROJECT_REF");
const webUrl = process.env["POC_WEB_URL"] ?? "https://tcf-poc-web.vercel.app";
const apply = process.argv.includes("--apply");

const desired: Record<string, string | boolean> = {
  site_url: webUrl,
  uri_allow_list: `${webUrl}/**,http://localhost:5173/**`,
  // Só contas criadas pelo administrador entram na PoC (sintéticas ou testadores autorizados).
  disable_signup: true,
  oauth_server_enabled: true,
  oauth_server_allow_dynamic_registration: true,
  oauth_server_authorization_path: "/oauth/consent",
  // C-1: acrescenta a URL do servidor MCP ao `aud` dos tokens do servidor OAuth. A função vem da
  // migration poc_save_and_token_hook e precisa existir no banco ANTES de o hook ser ligado.
  hook_custom_access_token_enabled: true,
  hook_custom_access_token_uri: "pg-functions://postgres/public/custom_access_token_hook",
};

// Login Google (decisão do proprietário): só entra quando o cliente OAuth do Google existir.
const googleId = process.env["GOOGLE_OAUTH_CLIENT_ID"];
const googleSecret = process.env["GOOGLE_OAUTH_CLIENT_SECRET"];
if (googleId && googleSecret) {
  desired["external_google_enabled"] = true;
  desired["external_google_client_id"] = googleId;
  desired["external_google_secret"] = googleSecret;
}

/** Nunca imprime valores de campos secretos. */
function shown(key: string, value: unknown): string {
  return key.includes("secret") ? (value ? '"***"' : JSON.stringify(value)) : JSON.stringify(value);
}

const endpoint = `https://api.supabase.com/v1/projects/${ref}/config/auth`;
const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };

async function current(): Promise<Record<string, unknown>> {
  const res = await fetch(endpoint, { headers });
  if (!res.ok) throw new Error(`GET config/auth: HTTP ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

// A API devolve campos secretos mascarados: não dá para comparar valores. Tratamos como
// "só escrita": reenvia se o remoto estiver vazio ou com --rotate-secrets.
const rotateSecrets = process.argv.includes("--rotate-secrets");
function same(key: string, remote: unknown, value: unknown): boolean {
  if (key.includes("secret")) return Boolean(remote) && !rotateSecrets;
  return remote === value;
}

const before = await current();
const changes = Object.entries(desired).filter(([key, value]) => !same(key, before[key], value));
for (const [key, value] of Object.entries(desired)) {
  const mark = same(key, before[key], value) ? "=" : "~";
  console.log(`${mark} ${key}: ${shown(key, before[key])} -> ${shown(key, value)}`);
}

if (!changes.length) {
  console.log("Nada a mudar.");
} else if (!apply) {
  console.log(`\n${changes.length} mudança(s). Rode com --apply para aplicar.`);
} else {
  const res = await fetch(endpoint, {
    method: "PATCH",
    headers,
    body: JSON.stringify(Object.fromEntries(changes)),
  });
  if (!res.ok) throw new Error(`PATCH config/auth: HTTP ${res.status} ${await res.text()}`);
  const after = await current();
  const pending = Object.entries(desired).filter(
    ([key, value]) => !(key.includes("secret") ? Boolean(after[key]) : after[key] === value),
  );
  console.log(
    pending.length ? `Ainda divergente: ${pending.map(([k]) => k).join(", ")}` : "Aplicado.",
  );
}
