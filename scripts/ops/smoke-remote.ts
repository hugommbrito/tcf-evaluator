/**
 * Teste de fumaça do PROJETO DE TESTE hospedado (bloco A do E2/E3), depois da transição ou de cada
 * reaplicação: OAuth 2.1 como um cliente MCP (descoberta, DCR, PKCE, consentimento com a sessão
 * própria, troca do código) e as ferramentas MCP com o usuário sintético A — perfil, consentimento
 * pela sessão própria, gravação idempotente, listagem, detalhe e exclusão —, e B sem ver nada de A.
 *
 * Lê o `.env.local` e nunca imprime tokens, senhas, URLs ou ids: só o nome de cada verificação e o
 * resultado. No fim, desfaz o que criou: exclui a produção de teste, revoga o consentimento de
 * armazenamento de A (a tela de consentimento volta a perguntar), apaga os clientes OAuth do teste e
 * as sessões dos usuários sintéticos.
 *
 * MUDANÇA REMOTA (dados sintéticos no projeto de teste): só com autorização do proprietário.
 * Uso: node scripts/ops/smoke-remote.ts
 * Requer em .env.local: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, POC_USER_{A,B}_{EMAIL,PASSWORD}.
 */
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { env, loadEnv, ROOT } from "../lib/env.ts";

loadEnv();
const SUPABASE_URL = env("SUPABASE_URL").replace(/\/$/, "");
const KEY = env("SUPABASE_PUBLISHABLE_KEY");
const MCP_URL = `${SUPABASE_URL}/functions/v1/mcp`;
const REDIRECT_URI = "http://localhost:8976/callback";
const CLIENT_PREFIX = "tcf-smoke-";

type Json = Record<string, unknown>;
const results: Array<{ name: string; ok: boolean }> = [];

function check(name: string, ok: boolean): void {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
}

async function jsonOf(res: Response): Promise<Json> {
  return (await res.json().catch(() => ({}))) as Json;
}

async function login(label: "A" | "B"): Promise<string> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: KEY, "content-type": "application/json" },
    body: JSON.stringify({
      email: env(`POC_USER_${label}_EMAIL`),
      password: env(`POC_USER_${label}_PASSWORD`),
    }),
  });
  if (!res.ok) throw new Error(`login ${label}: HTTP ${res.status}`);
  return String((await jsonOf(res))["access_token"]);
}

async function rpc(
  fn: string,
  token: string,
  args: Json = {},
): Promise<{ status: number; body: Json }> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: KEY, authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(args),
  });
  return { status: res.status, body: await jsonOf(res) };
}

/** Fluxo OAuth completo de um cliente MCP para o usuário dono de `session`. */
async function oauthToken(session: string): Promise<string> {
  const meta = await jsonOf(
    await fetch(`${SUPABASE_URL}/auth/v1/.well-known/oauth-authorization-server`),
  );
  const registered = await jsonOf(
    await fetch(String(meta["registration_endpoint"]), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: `${CLIENT_PREFIX}${randomBytes(4).toString("hex")}`,
        redirect_uris: [REDIRECT_URI],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      }),
    }),
  );
  const clientId = String(registered["client_id"]);
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const authorize = new URL(String(meta["authorization_endpoint"]));
  authorize.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: randomBytes(16).toString("base64url"),
    scope: "openid email",
    resource: MCP_URL,
  }).toString();
  const redirect = await fetch(authorize, { redirect: "manual" });
  const authorizationId = new URL(
    redirect.headers.get("location") ?? "",
    SUPABASE_URL,
  ).searchParams.get("authorization_id");
  if (!authorizationId)
    throw new Error(`autorização sem authorization_id (HTTP ${redirect.status})`);
  const headers = { apikey: KEY, authorization: `Bearer ${session}` };
  const details = await jsonOf(
    await fetch(`${SUPABASE_URL}/auth/v1/oauth/authorizations/${authorizationId}`, { headers }),
  );
  let redirectUrl = typeof details["redirect_url"] === "string" ? details["redirect_url"] : null;
  if (!redirectUrl) {
    const consent = await jsonOf(
      await fetch(`${SUPABASE_URL}/auth/v1/oauth/authorizations/${authorizationId}/consent`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ action: "approve" }),
      }),
    );
    redirectUrl = String(consent["redirect_url"]);
  }
  const code = new URL(redirectUrl).searchParams.get("code") ?? "";
  const tokens = await jsonOf(
    await fetch(String(meta["token_endpoint"]), {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT_URI,
        client_id: clientId,
        code_verifier: verifier,
        resource: MCP_URL,
      }),
    }),
  );
  if (!tokens["access_token"]) throw new Error("troca do código sem access_token");
  return String(tokens["access_token"]);
}

function claims(token: string): Json {
  return JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()) as Json;
}

async function connect(token: string): Promise<Client> {
  const client = new Client({ name: "tcf-smoke-remote", version: "0.1.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(MCP_URL), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    }),
  );
  return client;
}

async function tool(client: Client, name: string, args: Json = {}) {
  const r = await client.callTool({ name, arguments: args });
  const text = ((r.content ?? []) as Array<{ text?: string }>).map((c) => c.text ?? "").join("\n");
  return {
    isError: r.isError === true,
    structured: r.structuredContent as Json | undefined,
    code: text.match(/"code":"([A-Z_]+)"/)?.[1] ?? null,
  };
}

function cleanupRemote(): void {
  const query =
    `delete from auth.oauth_clients where client_name like '${CLIENT_PREFIX}%'; ` +
    "delete from auth.sessions where user_id in (select id from auth.users where email like '%@example.com')";
  execFileSync(
    join(ROOT, "node_modules/.bin/supabase"),
    ["db", "query", "--remote", "--yes", "--agent", "no", query],
    { cwd: ROOT, stdio: ["ignore", "ignore", "ignore"] },
  );
}

const fixture = JSON.parse(
  readFileSync(
    join(ROOT, "packages/schemas/fixtures/valid/save-assessment-t2-complete.json"),
    "utf8",
  ),
) as { data: Json };
const payload: Json = { ...structuredClone(fixture.data), request_id: randomUUID() };

let mcpA: Client | undefined;
let mcpB: Client | undefined;
let sessionA = "";
let productionId: string | null = null;
try {
  sessionA = await login("A");
  const sessionB = await login("B");

  // OAuth: a audiência do MCP só no token do cliente OAuth (ADR-14).
  const tokenA = await oauthToken(sessionA);
  const aud = claims(tokenA)["aud"];
  check("token OAuth de A traz a audiência do MCP", Array.isArray(aud) && aud.includes(MCP_URL));
  check("sessão própria sem a audiência do MCP", claims(sessionA)["aud"] === "authenticated");

  // ADR-19 no hospedado: a Data API expõe só funções do schema api (E-07: conferir o PostgREST remoto).
  const table = await fetch(`${SUPABASE_URL}/rest/v1/assessments?select=id`, {
    headers: { apikey: KEY, authorization: `Bearer ${tokenA}` },
  });
  check(
    "Data API não expõe tabelas (token do cliente OAuth)",
    table.status === 404 || table.status === 406,
  );
  const appSchema = await fetch(`${SUPABASE_URL}/rest/v1/assessments?select=id`, {
    headers: { apikey: KEY, authorization: `Bearer ${tokenA}`, "accept-profile": "app" },
  });
  check("schema app recusado pela Data API", appSchema.status === 406);
  const graphql = await fetch(`${SUPABASE_URL}/graphql/v1`, {
    method: "POST",
    headers: { apikey: KEY, authorization: `Bearer ${tokenA}`, "content-type": "application/json" },
    body: JSON.stringify({ query: "{ __typename }" }),
  });
  const gql = await jsonOf(graphql);
  check("GraphQL fora dos schemas expostos", graphql.status >= 400 || Array.isArray(gql["errors"]));

  mcpA = await connect(tokenA);
  const tools = (await mcpA.listTools()).tools.map((t) => t.name);
  check(
    "MCP lista as ferramentas do produto",
    tools.includes("save_assessment") && tools.length >= 10,
  );

  // E2/E3: ferramentas novas e o recurso do widget (TRK-07) publicados.
  for (const name of [
    "count_words",
    "get_progress",
    "compare_revisions",
    "get_error_patterns",
    "show_dashboard",
  ]) {
    check(`ferramenta ${name} publicada`, tools.includes(name));
  }
  const resources = (await mcpA.listResources()).resources;
  check(
    "recurso do painel publicado com o MIME de MCP App",
    resources.some(
      (r) => r.uri === "ui://tcf/dashboard-v1.html" && r.mimeType === "text/html;profile=mcp-app",
    ),
  );
  const counted = await tool(mcpA, "count_words", {
    task_type: 1,
    text: "Bonjour à tous, c'est-à-dire vous.",
  });
  check(
    "count_words no hospedado",
    (counted.structured?.["total"] as Json | undefined)?.["words"] === 5,
  );

  const profile = await tool(mcpA, "get_profile");
  check(
    "get_profile pelo MCP",
    !profile.isError && Array.isArray(profile.structured?.["consents"]),
  );

  const grantViaOauth = await rpc("set_consent", tokenA, {
    p_purpose: "storage",
    p_granted: true,
    p_policy_version: "0.1.0",
  });
  check(
    "conceder consentimento com o token do cliente OAuth é recusado (403)",
    grantViaOauth.status === 403,
  );

  const noConsent = await tool(mcpA, "save_assessment", payload);
  check("sem consentimento: CONSENT_REQUIRED, nada salvo", noConsent.code === "CONSENT_REQUIRED");

  const grant = await rpc("set_consent", sessionA, {
    p_purpose: "storage",
    p_granted: true,
    p_policy_version: "0.1.0",
  });
  check(
    "A concede armazenamento pela sessão própria",
    grant.status === 200 && grant.body["granted"] === true,
  );

  const saved = await tool(mcpA, "save_assessment", payload);
  const result = saved.structured?.["result"] as Json | undefined;
  productionId = (result?.["production_id"] as string | undefined) ?? null;
  const assessmentId = result?.["assessment_id"] as string | undefined;
  check(
    "save_assessment: saved",
    saved.structured?.["status"] === "saved" && Boolean(assessmentId),
  );

  const again = await tool(mcpA, "save_assessment", payload);
  check(
    "repetição com o mesmo request_id: already_saved, mesmo id",
    again.structured?.["status"] === "already_saved" &&
      (again.structured?.["result"] as Json | undefined)?.["assessment_id"] === assessmentId,
  );

  const progress = await tool(mcpA, "get_progress", {});
  check(
    "get_progress com a avaliação na série da tarefa",
    ((progress.structured?.["task_series"] ?? []) as Json[]).some(
      (x) => x["task_type"] === 2 && x["count"] === 1,
    ),
  );

  const list = await tool(mcpA, "list_assessments", { limit: 10 });
  const items = (list.structured?.["items"] ?? []) as Json[];
  check(
    "list_assessments traz a avaliação, origem mcp",
    items.some((i) => i["assessment_id"] === assessmentId && i["source_kind"] === "mcp"),
  );

  const detail = await tool(mcpA, "get_assessment", { assessment_id: assessmentId });
  const input = detail.structured?.["input"] as Json | undefined;
  check(
    "get_assessment devolve o texto exatamente como salvo",
    input?.["original_text"] === (payload["input"] as Json)["original_text"],
  );

  const tokenB = await oauthToken(sessionB);
  mcpB = await connect(tokenB);
  const listB = await tool(mcpB, "list_assessments", { limit: 50 });
  const itemsB = (listB.structured?.["items"] ?? []) as Json[];
  check(
    "B não vê a avaliação de A na listagem",
    !itemsB.some((i) => i["assessment_id"] === assessmentId),
  );
  const detailB = await tool(mcpB, "get_assessment", { assessment_id: assessmentId });
  check("B não abre a avaliação de A (NOT_FOUND)", detailB.code === "NOT_FOUND");
  const restB = await rpc("get_assessment", sessionB, { p_assessment_id: assessmentId });
  check("B não abre a avaliação de A pela Data API (404)", restB.status === 404);

  const deleted = await tool(mcpA, "delete_production", {
    production_id: productionId,
    confirm: true,
  });
  check(
    "delete_production com confirmação",
    !deleted.isError && deleted.structured?.["kind"] === "production",
  );
  if (!deleted.isError) productionId = null;
  const after = await tool(mcpA, "get_assessment", { assessment_id: assessmentId });
  check("depois da exclusão: NOT_FOUND", after.code === "NOT_FOUND");
} catch (error) {
  check(
    `execução sem erro inesperado (${error instanceof Error ? error.message.slice(0, 80) : "erro"})`,
    false,
  );
} finally {
  if (mcpA && productionId) {
    await tool(mcpA, "delete_production", { production_id: productionId, confirm: true }).catch(
      () => undefined,
    );
  }
  if (sessionA) {
    await rpc("set_consent", sessionA, {
      p_purpose: "storage",
      p_granted: false,
      p_policy_version: "0.1.0",
    });
  }
  await mcpA?.close().catch(() => undefined);
  await mcpB?.close().catch(() => undefined);
  cleanupRemote();
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} verificações passaram.`);
process.exit(failed ? 1 : 0);
