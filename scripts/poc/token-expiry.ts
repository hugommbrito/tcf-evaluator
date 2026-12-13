/**
 * POC-04 / T0-02 — token expirado e renovação. Reduz temporariamente a validade dos tokens do
 * projeto de TESTE (jwt_exp) pela Management API, obtém um token OAuth, espera vencer, confere
 * que o servidor MCP recusa e que o refresh token emite um novo que funciona. Restaura o jwt_exp
 * original no `finally`, mesmo em caso de falha.
 *
 * Uso: node scripts/poc/token-expiry.ts   (mudança remota temporária: autorização do proprietário)
 */
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { env, loadEnv, reporter } from "./lib.ts";
import { oauthTokens } from "./oauth-client.ts";

loadEnv();
const r = reporter();
const MCP_URL = `${env("SUPABASE_URL")}/functions/v1/mcp`;
const CONFIG = `https://api.supabase.com/v1/projects/${env("SUPABASE_PROJECT_REF")}/config/auth`;
const ADMIN = {
  authorization: `Bearer ${env("SUPABASE_ACCESS_TOKEN")}`,
  "content-type": "application/json",
};
const SHORT_TTL = 60;

async function jwtExp(): Promise<number> {
  const res = await fetch(CONFIG, { headers: ADMIN });
  if (!res.ok) throw new Error(`GET config/auth: HTTP ${res.status}`);
  return Number(((await res.json()) as { jwt_exp?: number }).jwt_exp);
}
async function setJwtExp(value: number): Promise<void> {
  const res = await fetch(CONFIG, {
    method: "PATCH",
    headers: ADMIN,
    body: JSON.stringify({ jwt_exp: value }),
  });
  if (!res.ok) throw new Error(`PATCH jwt_exp: HTTP ${res.status} ${await res.text()}`);
  for (let i = 0; i < 20 && (await jwtExp()) !== value; i++)
    await new Promise((ok) => setTimeout(ok, 1000));
}
async function mcpWorks(token: string): Promise<string> {
  try {
    const client = new Client({ name: "tcf-poc-token-expiry", version: "0.1.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(MCP_URL), {
        requestInit: { headers: { authorization: `Bearer ${token}` } },
      }),
    );
    await client.listTools();
    await client.close();
    return "OK";
  } catch (error) {
    return (
      String(error instanceof Error ? error.message : error).match(/"code":"([A-Z_]+)"/)?.[1] ??
      "recusado"
    );
  }
}
function ttl(token: string): number {
  const p = JSON.parse(Buffer.from(String(token.split(".")[1]), "base64url").toString()) as {
    exp: number;
    iat: number;
  };
  return p.exp - p.iat;
}

const original = await jwtExp();
r.info("jwt_exp original", `${original} s`);
try {
  await setJwtExp(SHORT_TTL);
  // Novos tokens passam a sair com validade curta (pode levar alguns segundos para propagar).
  let tokens = await oauthTokens(env("POC_USER_A_EMAIL"), env("POC_USER_A_PASSWORD"), MCP_URL);
  for (let i = 0; i < 10 && ttl(tokens.accessToken) !== SHORT_TTL; i++) {
    await new Promise((ok) => setTimeout(ok, 3000));
    tokens = await oauthTokens(env("POC_USER_A_EMAIL"), env("POC_USER_A_PASSWORD"), MCP_URL);
  }
  r.check(
    `token emitido com validade de ${SHORT_TTL} s`,
    ttl(tokens.accessToken) === SHORT_TTL,
    `${ttl(tokens.accessToken)} s`,
  );
  r.check("token válido: MCP aceita", (await mcpWorks(tokens.accessToken)) === "OK");

  const exp = JSON.parse(
    Buffer.from(String(tokens.accessToken.split(".")[1]), "base64url").toString(),
  ).exp as number;
  const wait = Math.max(0, exp * 1000 - Date.now()) + 5000;
  r.info("aguardando o token vencer", `${Math.round(wait / 1000)} s`);
  await new Promise((ok) => setTimeout(ok, wait));
  const expired = await mcpWorks(tokens.accessToken);
  r.check("token expirado: MCP recusa", expired !== "OK", expired);

  const refreshed = await fetch(tokens.tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: tokens.refreshToken,
      client_id: tokens.clientId,
    }),
  });
  const body = (await refreshed.json()) as { access_token?: string };
  r.check(
    "refresh token emite novo access token",
    refreshed.ok && Boolean(body.access_token),
    `HTTP ${refreshed.status}`,
  );
  r.check(
    "novo token (renovado) é aceito pelo MCP, com a audiência do MCP",
    (await mcpWorks(String(body.access_token))) === "OK",
  );
} finally {
  await setJwtExp(original);
  r.check(
    "jwt_exp restaurado ao valor original",
    (await jwtExp()) === original,
    `${await jwtExp()} s`,
  );
}
r.finish();
