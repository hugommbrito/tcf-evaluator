/**
 * Acesso ao stack LOCAL do Supabase para os testes de integração (BE-04 em diante).
 *
 * - Endereços e chaves vêm de `supabase status` em tempo de execução: são as chaves de desenvolvimento
 *   do stack local, nunca gravadas em arquivo nem impressas. Nada aqui aponta para projeto remoto.
 * - Usuários sintéticos (example.test) criados pela API de admin local e apagados no fim.
 * Pré-requisito: `corepack pnpm exec supabase start` (Auth, REST e Kong).
 */
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));

export type Stack = {
  apiUrl: string;
  publishableKey: string;
  serviceRoleKey: string;
};

let cached: Stack | undefined;

export function stack(): Stack {
  if (cached) return cached;
  const raw = execFileSync(
    `${ROOT}node_modules/.bin/supabase`,
    ["status", "-o", "json", "--agent", "no"],
    { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  );
  const status = JSON.parse(raw.slice(raw.indexOf("{"))) as Record<string, string | undefined>;
  const apiUrl = status["API_URL"];
  const publishableKey = status["PUBLISHABLE_KEY"] ?? status["ANON_KEY"];
  const serviceRoleKey = status["SERVICE_ROLE_KEY"];
  if (!apiUrl || !publishableKey || !serviceRoleKey) {
    throw new Error("stack local incompleto: rode `supabase start` (Auth, REST e Kong)");
  }
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(apiUrl)) {
    throw new Error("os testes de integração só rodam contra o stack local");
  }
  cached = { apiUrl, publishableKey, serviceRoleKey };
  return cached;
}

export type TestUser = { id: string; email: string; accessToken: string };

function adminHeaders(): Record<string, string> {
  const { serviceRoleKey } = stack();
  return {
    apikey: serviceRoleKey,
    authorization: `Bearer ${serviceRoleKey}`,
    "content-type": "application/json",
  };
}

/** Cria um usuário sintético e devolve o token de uma sessão comum (sem client_id). */
export async function createUser(label: string): Promise<TestUser> {
  const { apiUrl, publishableKey } = stack();
  const email = `it-${label}-${randomUUID().slice(0, 8)}@example.test`;
  const password = randomUUID();
  const created = await fetch(`${apiUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: adminHeaders(),
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  if (!created.ok) throw new Error(`criar usuário: HTTP ${created.status}`);
  const { id } = (await created.json()) as { id: string };
  const login = await fetch(`${apiUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: publishableKey, "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!login.ok) throw new Error(`login: HTTP ${login.status}`);
  const { access_token } = (await login.json()) as { access_token: string };
  return { id, email, accessToken: access_token };
}

export async function deleteUser(user: TestUser): Promise<void> {
  const { apiUrl } = stack();
  await fetch(`${apiUrl}/auth/v1/admin/users/${user.id}`, {
    method: "DELETE",
    headers: adminHeaders(),
  });
}

/** Chamada à Data API como o usuário (ou só com a chave publicável, se `token` for nulo). */
export async function rest(
  path: string,
  token: string | null,
  init: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<{ status: number; body: unknown }> {
  const { apiUrl, publishableKey } = stack();
  const headers: Record<string, string> = {
    apikey: publishableKey,
    "content-type": "application/json",
    ...init.headers,
  };
  if (token) headers["authorization"] = `Bearer ${token}`;
  const response = await fetch(`${apiUrl}${path}`, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"),
    headers,
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
  const text = await response.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    // corpo não-JSON fica como texto
  }
  return { status: response.status, body };
}

/** Chama uma função do schema api pela Data API. */
export function rpc(name: string, token: string | null, args: Record<string, unknown> = {}) {
  return rest(`/rest/v1/rpc/${name}`, token, { body: args });
}
