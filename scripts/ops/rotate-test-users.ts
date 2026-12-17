/**
 * Higiene do AMBIENTE DE TESTE (passo 8 do runbook de transição): troca as senhas dos usuários
 * sintéticos A e B, encerra as sessões deles e apaga os clientes OAuth existentes (os da PoC e os de
 * testes antigos). As senhas novas vão só para o `.env.local`; nada é impresso além de contagens.
 *
 * Trocar a senha não derruba um refresh token já emitido (o conector de quem testou a PoC). Por isso
 * as sessões são apagadas, e apagar um cliente OAuth leva junto as autorizações, os consentimentos e
 * as sessões dele (cascata do Auth). O ChatGPT precisa reconectar depois.
 *
 * Sem `--apply`, só mostra o que faria. MUDANÇA REMOTA com `--apply`: só com autorização do
 * proprietário. Recusa e-mails que não sejam do domínio reservado example.com (usuários sintéticos).
 *
 * Uso: node scripts/ops/rotate-test-users.ts [--apply]
 * Requer em .env.local: SUPABASE_URL, SUPABASE_SECRET_KEY, POC_USER_A_EMAIL, POC_USER_B_EMAIL.
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ENV_FILE, env, loadEnv, ROOT } from "../lib/env.ts";

loadEnv();
const apply = process.argv.includes("--apply");
const base = `${env("SUPABASE_URL")}/auth/v1/admin/users`;
const headers = { apikey: env("SUPABASE_SECRET_KEY"), "content-type": "application/json" };

const USERS = [
  { label: "A", emailVar: "POC_USER_A_EMAIL", passwordVar: "POC_USER_A_PASSWORD" },
  { label: "B", emailVar: "POC_USER_B_EMAIL", passwordVar: "POC_USER_B_PASSWORD" },
] as const;

/** Troca (ou acrescenta) `NOME=valor` no .env.local sem tocar nas outras linhas. */
function setEnvLine(content: string, name: string, value: string): string {
  const line = `${name}=${value}`;
  const pattern = new RegExp(`^${name}=.*$`, "m");
  return pattern.test(content)
    ? content.replace(pattern, line)
    : `${content.replace(/\n?$/, "\n")}${line}\n`;
}

function sql(query: string): string {
  return execFileSync(
    join(ROOT, "node_modules/.bin/supabase"),
    ["db", "query", "--remote", "--yes", "--agent", "no", "-o", "json", query],
    { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  );
}

const list = await fetch(`${base}?per_page=100`, { headers });
if (!list.ok) throw new Error(`Listar usuários: HTTP ${list.status}`);
const users = ((await list.json()) as { users: Array<{ id: string; email?: string }> }).users;

const targets = USERS.map((u) => {
  const email = env(u.emailVar).toLowerCase();
  if (!email.endsWith("@example.com")) throw new Error(`${u.label}: só usuários sintéticos`);
  const found = users.find((x) => x.email?.toLowerCase() === email);
  if (!found) throw new Error(`${u.label}: usuário sintético não existe no projeto`);
  return { ...u, id: found.id };
});

console.log(
  `Usuários sintéticos: ${targets.map((t) => t.label).join(", ")}; total no projeto: ${users.length}`,
);
if (!apply) {
  console.log("Simulação: trocaria as senhas, encerraria as sessões e apagaria os clientes OAuth.");
  process.exit(0);
}

let envContent = readFileSync(ENV_FILE, "utf8");
for (const t of targets) {
  const password = randomBytes(24).toString("base64url");
  const res = await fetch(`${base}/${t.id}`, {
    method: "PUT",
    headers,
    body: JSON.stringify({ password }),
  });
  if (!res.ok) throw new Error(`Senha de ${t.label}: HTTP ${res.status}`);
  envContent = setEnvLine(envContent, t.passwordVar, password);
  // Grava a cada usuário: se o seguinte falhar, a senha já trocada não se perde.
  writeFileSync(ENV_FILE, envContent, { mode: 0o600 });
  console.log(`${t.label}: senha trocada (gravada só no .env.local)`);
}

const ids = targets.map((t) => `'${t.id}'::uuid`).join(", ");
sql("delete from auth.oauth_clients");
sql(`delete from auth.sessions where user_id in (${ids})`);
const counts = sql(
  `select (select count(*) from auth.oauth_clients) as oauth_clients, (select count(*) from auth.sessions where user_id in (${ids})) as sessions`,
);
const row = JSON.parse(counts.slice(counts.indexOf("["))) as Array<Record<string, number>>;
console.log(
  `Clientes OAuth: ${row[0]?.["oauth_clients"]}; sessões de A e B: ${row[0]?.["sessions"]}`,
);
