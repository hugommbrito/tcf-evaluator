/**
 * Cria (se ainda não existem) os usuários sintéticos A e B no projeto de teste, com senha
 * aleatória gravada só no .env.local. E-mails em example.com: domínio reservado, sem pessoa real.
 *
 * Uso: node scripts/poc/create-test-users.ts
 * Requer em .env.local: SUPABASE_URL, SUPABASE_SECRET_KEY. Opcional: POC_TESTER_EMAILS.
 */
import { appendFileSync } from "node:fs";
import { env, loadEnv, ROOT, randomToken } from "./lib.ts";

loadEnv();
const base = `${env("SUPABASE_URL")}/auth/v1/admin/users`;
const headers = { apikey: env("SUPABASE_SECRET_KEY"), "content-type": "application/json" };

const USERS = [
  { label: "A", email: "poc-user-a@example.com", passwordVar: "POC_USER_A_PASSWORD" },
  { label: "B", email: "poc-user-b@example.com", passwordVar: "POC_USER_B_PASSWORD" },
] as const;

const list = await fetch(`${base}?per_page=100`, { headers });
if (!list.ok) throw new Error(`Listar usuários: HTTP ${list.status}`);
const existing = new Set(
  ((await list.json()) as { users: { email?: string }[] }).users.map((u) => u.email),
);

for (const user of USERS) {
  if (existing.has(user.email)) {
    const hasPassword = Boolean(process.env[user.passwordVar]);
    console.log(`${user.label}: já existe${hasPassword ? "" : " (senha não está no .env.local)"}`);
    continue;
  }
  const password = randomToken(24);
  const res = await fetch(base, {
    method: "POST",
    headers,
    body: JSON.stringify({ email: user.email, password, email_confirm: true }),
  });
  if (!res.ok) throw new Error(`Criar ${user.label}: HTTP ${res.status} ${await res.text()}`);
  appendFileSync(
    `${ROOT}.env.local`,
    `POC_USER_${user.label}_EMAIL=${user.email}\n${user.passwordVar}=${password}\n`,
    {
      mode: 0o600,
    },
  );
  console.log(`${user.label}: criado (${user.email}); senha gravada em .env.local`);
}

// Testadores reais autorizados (login Google). Com o cadastro aberto desligado, a conta precisa
// existir antes; o Supabase vincula a identidade Google ao mesmo e-mail no primeiro login.
// Sem senha: só entram pelo Google. E-mails ficam só no .env.local e no projeto de teste.
const testers = (process.env["POC_TESTER_EMAILS"] ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);
for (const [index, email] of testers.entries()) {
  const label = `testador ${index + 1}`;
  if (existing.has(email)) {
    console.log(`${label}: já existe`);
    continue;
  }
  const res = await fetch(base, {
    method: "POST",
    headers,
    body: JSON.stringify({ email, email_confirm: true }),
  });
  if (!res.ok) throw new Error(`Criar ${label}: HTTP ${res.status}`);
  console.log(`${label}: criado`);
}
