/**
 * POC-06 / T0-04 e T0-05 — idempotência sob concorrência, resposta perdida e isolamento A/B por
 * todos os caminhos (MCP, RPC e REST do PostgREST), contra o projeto de teste.
 *
 * Uso: node scripts/poc/isolation-idempotency.ts
 * Requer em .env.local: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, POC_USER_{A,B}_{EMAIL,PASSWORD}.
 * Grava avaliações SINTÉTICAS dos usuários sintéticos A e B. Não imprime tokens.
 */
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { env, loadEnv, reporter } from "./lib.ts";
import { oauthAccessToken, passwordSession } from "./oauth-client.ts";

loadEnv();
const r = reporter();
const SUPABASE_URL = env("SUPABASE_URL");
const PUBLISHABLE = env("SUPABASE_PUBLISHABLE_KEY");
const MCP_URL = `${SUPABASE_URL}/functions/v1/mcp`;
const REST = `${SUPABASE_URL}/rest/v1`;

type Saved = { id?: string; status?: string };

const A = { email: env("POC_USER_A_EMAIL"), password: env("POC_USER_A_PASSWORD") };
const B = { email: env("POC_USER_B_EMAIL"), password: env("POC_USER_B_PASSWORD") };
const tokenA = await oauthAccessToken(A.email, A.password, MCP_URL);
const tokenB = await oauthAccessToken(B.email, B.password, MCP_URL);
const sessionB = await passwordSession(B.email, B.password);
const subB = String(
  (
    JSON.parse(Buffer.from(String(tokenB.split(".")[1]), "base64url").toString()) as {
      sub?: string;
    }
  ).sub,
);

function rest(token: string | null, path: string, init: RequestInit = {}): Promise<Response> {
  const headers: Record<string, string> = {
    apikey: PUBLISHABLE,
    "content-type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers["authorization"] = `Bearer ${token}`;
  return fetch(`${REST}${path}`, { ...init, headers });
}

async function rpcSave(
  token: string,
  requestId: string,
  task: number,
  score: number,
  signal?: AbortSignal,
) {
  const res = await rest(token, "/rpc/save_test_assessment", {
    method: "POST",
    headers: { accept: "application/vnd.pgrst.object+json" },
    body: JSON.stringify({ p_request_id: requestId, p_task: task, p_score: score }),
    ...(signal ? { signal } : {}),
  });
  const body = (await res.json().catch(() => ({}))) as Saved & { message?: string };
  return { status: res.status, body };
}

async function rowsFor(token: string, requestId: string): Promise<string[]> {
  const res = await rest(token, `/poc_assessments?request_id=eq.${requestId}&select=id`);
  return ((await res.json()) as { id: string }[]).map((row) => row.id);
}

async function mcpClient(token: string): Promise<Client> {
  const client = new Client({ name: "tcf-poc-poc06", version: "0.1.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(MCP_URL), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    }),
  );
  return client;
}

// 1. Concorrência pelo MCP: 6 clientes, mesmo request_id e payload ----------------------------
{
  const requestId = crypto.randomUUID();
  const clients = await Promise.all(Array.from({ length: 6 }, () => mcpClient(tokenA)));
  const results = await Promise.all(
    clients.map((c) =>
      c.callTool({
        name: "save_test_assessment",
        arguments: { request_id: requestId, task: 1, score: 11 },
      }),
    ),
  );
  await Promise.all(clients.map((c) => c.close()));
  const saved = results.map((res) => res.structuredContent as Saved | undefined);
  const ids = new Set(saved.map((s) => s?.id));
  const statuses = saved.map((s) => s?.status);
  r.check(
    "MCP concorrente (6×): todas confirmam e devolvem o mesmo id",
    results.every((res) => !res.isError) && ids.size === 1,
    `saved=${statuses.filter((s) => s === "saved").length}, already_saved=${statuses.filter((s) => s === "already_saved").length}`,
  );
  r.check(
    "MCP concorrente: exatamente 1 linha no banco",
    (await rowsFor(tokenA, requestId)).length === 1,
  );
}

// 2. Concorrência pela RPC: 10 chamadas, mesmo payload; depois corrida com payloads diferentes ---
{
  const requestId = crypto.randomUUID();
  const calls = await Promise.all(
    Array.from({ length: 10 }, () => rpcSave(tokenA, requestId, 3, 15)),
  );
  const ids = new Set(calls.map((c) => c.body.id));
  r.check(
    "RPC concorrente (10×): todas 200 com o mesmo id",
    calls.every((c) => c.status === 200) && ids.size === 1,
    `saved=${calls.filter((c) => c.body.status === "saved").length}`,
  );
  r.check(
    "RPC concorrente: exatamente 1 gravação 'saved'",
    calls.filter((c) => c.body.status === "saved").length === 1,
  );

  const raceId = crypto.randomUUID();
  const race = await Promise.all(
    [10, 11, 12, 13, 14].map((score) => rpcSave(tokenA, raceId, 2, score)),
  );
  const winners = race.filter((c) => c.status === 200);
  const conflicts = race.filter(
    (c) => c.status === 409 && c.body.message === "IDEMPOTENCY_CONFLICT",
  );
  r.check(
    "corrida com payloads diferentes: 1 vence, 4 recebem IDEMPOTENCY_CONFLICT (409)",
    winners.length === 1 && conflicts.length === 4,
    `200=${winners.length}, 409=${conflicts.length}`,
  );
  r.check("corrida: exatamente 1 linha no banco", (await rowsFor(tokenA, raceId)).length === 1);
}

// 3. Resposta perdida após o commit ------------------------------------------------------------
{
  // (a) A resposta chega, mas o cliente a "perde" e repete.
  const requestId = crypto.randomUUID();
  const lost = await rpcSave(tokenA, requestId, 1, 9);
  const retry = await rpcSave(tokenA, requestId, 1, 9);
  r.check(
    "resposta perdida: a nova tentativa devolve o mesmo id com already_saved",
    lost.status === 200 && retry.body.status === "already_saved" && retry.body.id === lost.body.id,
  );

  // (b) Requisição abortada no meio do caminho: o cliente não sabe se gravou.
  const abortedId = crypto.randomUUID();
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 40);
  let aborted = false;
  try {
    await rpcSave(tokenA, abortedId, 2, 12, controller.signal);
  } catch {
    aborted = true;
  }
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const recovery = await rpcSave(tokenA, abortedId, 2, 12);
  const rows = await rowsFor(tokenA, abortedId);
  r.check(
    "requisição abortada: a nova tentativa confirma e há exatamente 1 linha",
    recovery.status === 200 &&
      ["saved", "already_saved"].includes(String(recovery.body.status)) &&
      rows.length === 1,
    `${aborted ? "abortada" : "não chegou a abortar"}; retentativa=${recovery.body.status} (${recovery.body.status === "already_saved" ? "a primeira tinha gravado" : "a primeira não tinha gravado"})`,
  );
}

// 4. Isolamento por REST e RPC diretos ----------------------------------------------------------
const aRequest = crypto.randomUUID();
const aRow = (await rpcSave(tokenA, aRequest, 2, 13)).body;
r.check(
  "controle: A grava pela RPC e lê pelo REST",
  (await rowsFor(tokenA, aRequest)).includes(String(aRow.id)),
);

for (const [label, token] of [
  ["token OAuth de B", tokenB],
  ["sessão comum de B", sessionB],
] as const) {
  const byId = await rest(token, `/poc_assessments?id=eq.${aRow.id}&select=*`);
  r.check(
    `${label}: REST por id de A → vazio`,
    byId.status === 200 && ((await byId.json()) as unknown[]).length === 0,
  );
  const all = await rest(token, "/poc_assessments?select=id,user_id");
  const rows = (await all.json()) as { id: string; user_id: string }[];
  r.check(
    `${label}: REST sem filtro só devolve linhas de B`,
    all.status === 200 &&
      rows.every((row) => row.user_id === subB) &&
      !rows.some((row) => row.id === aRow.id),
    `${rows.length} linhas`,
  );
}

const insertForA = await rest(tokenB, "/poc_assessments", {
  method: "POST",
  body: JSON.stringify({
    user_id: "00000000-0000-4000-8000-00000000000a",
    request_id: crypto.randomUUID(),
    task: 1,
    score: 10,
  }),
});
r.check(
  "B: REST insert com user_id escolhido → negado",
  insertForA.status === 401 || insertForA.status === 403,
  `HTTP ${insertForA.status}`,
);

const patch = await rest(tokenB, `/poc_assessments?id=eq.${aRow.id}`, {
  method: "PATCH",
  body: JSON.stringify({ score: 20 }),
});
r.check(
  "B: REST update na linha de A → negado",
  patch.status === 401 || patch.status === 403,
  `HTTP ${patch.status}`,
);

const del = await rest(tokenB, `/poc_assessments?id=eq.${aRow.id}`, { method: "DELETE" });
r.check(
  "B: REST delete na linha de A → negado",
  del.status === 401 || del.status === 403,
  `HTTP ${del.status}`,
);
r.check(
  "linha de A intacta após as tentativas de B",
  (await rowsFor(tokenA, aRequest)).length === 1,
);

const bSameKey = await rpcSave(tokenB, aRequest, 3, 8);
r.check(
  "B: RPC com o request_id de A grava linha própria (não toca a de A)",
  bSameKey.status === 200 && bSameKey.body.status === "saved" && bSameKey.body.id !== aRow.id,
);

const hook = await rest(tokenB, "/rpc/custom_access_token_hook", {
  method: "POST",
  body: JSON.stringify({ event: { claims: { client_id: "x", iss: "https://x/auth/v1" } } }),
});
r.check(
  "B: hook de token não pode ser chamado pela API",
  hook.status === 401 || hook.status === 403 || hook.status === 404,
  `HTTP ${hook.status}`,
);

// 5. Anônimo e token forjado --------------------------------------------------------------------
const anonRead = await rest(null, "/poc_assessments?select=*");
r.check(
  "anônimo (só chave publicável): leitura negada",
  anonRead.status === 401 || anonRead.status === 403,
  `HTTP ${anonRead.status}`,
);
const anonRpc = await rest(null, "/rpc/save_test_assessment", {
  method: "POST",
  body: JSON.stringify({ p_request_id: crypto.randomUUID(), p_task: 1, p_score: 1 }),
});
r.check(
  "anônimo: RPC de gravação negada",
  anonRpc.status === 401 || anonRpc.status === 403,
  `HTTP ${anonRpc.status}`,
);

const [h, p, s] = tokenB.split(".");
const claims = JSON.parse(Buffer.from(String(p), "base64url").toString()) as Record<
  string,
  unknown
>;
const forged = `${h}.${Buffer.from(JSON.stringify({ ...claims, sub: "00000000-0000-4000-8000-00000000000a" })).toString("base64url")}.${s}`;
const forgedRead = await rest(forged, "/poc_assessments?select=*");
r.check(
  "token de B com sub de A (assinatura inválida): REST recusa",
  forgedRead.status === 401,
  `HTTP ${forgedRead.status}`,
);
let forgedMcp = "aceitou";
try {
  const c = await mcpClient(forged);
  await c.listTools();
  await c.close();
} catch (error) {
  forgedMcp =
    String(error instanceof Error ? error.message : error).match(/"code":"([A-Z_]+)"/)?.[1] ??
    "recusado";
}
r.check("token forjado: MCP recusa", forgedMcp !== "aceitou", forgedMcp);

r.finish();
