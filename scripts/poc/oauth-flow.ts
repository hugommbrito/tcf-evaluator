/**
 * POC-04 / T0-02 — fluxo OAuth 2.1 completo contra o servidor OAuth do Supabase, sem navegador.
 * O script faz o papel de um cliente OAuth público (como o ChatGPT) e do usuário A na tela de
 * consentimento (mesmos endpoints que o supabase-js usa no poc-web).
 *
 * Uso: node scripts/poc/oauth-flow.ts
 * Requer em .env.local: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, POC_USER_A_EMAIL, POC_USER_A_PASSWORD.
 * Opcional: POC_MCP_RESOURCE (URL do servidor MCP, enviada como `resource` — RFC 8707).
 * Não imprime tokens nem senhas; só claims e resultados.
 */
import type { webcrypto } from "node:crypto";
import { base64url, env, loadEnv, randomToken, reporter } from "./lib.ts";

loadEnv();
const r = reporter();
const SUPABASE_URL = env("SUPABASE_URL");
const PUBLISHABLE = env("SUPABASE_PUBLISHABLE_KEY");
const AUTH = `${SUPABASE_URL}/auth/v1`;
const REDIRECT_URI = "http://localhost:8976/callback";
const RESOURCE = process.env["POC_MCP_RESOURCE"] ?? `${SUPABASE_URL}/functions/v1/mcp`;

type Json = Record<string, unknown>;

async function json(res: Response): Promise<Json> {
  const text = await res.text();
  try {
    return JSON.parse(text) as Json;
  } catch {
    return { raw: text.slice(0, 200) };
  }
}

function decodeJwt(token: string): {
  header: Json;
  payload: Json;
  signingInput: string;
  signature: Uint8Array;
} {
  const [h = "", p = "", s = ""] = token.split(".");
  return {
    header: JSON.parse(Buffer.from(h, "base64url").toString()) as Json,
    payload: JSON.parse(Buffer.from(p, "base64url").toString()) as Json,
    signingInput: `${h}.${p}`,
    signature: new Uint8Array(Buffer.from(s, "base64url")),
  };
}

async function verifyEs256(
  token: string,
  jwks: { keys: (webcrypto.JsonWebKey & { kid?: string })[] },
): Promise<boolean> {
  const { header, signingInput, signature } = decodeJwt(token);
  const jwk = jwks.keys.find((k) => k.kid === header["kid"]);
  if (!jwk || header["alg"] !== "ES256") return false;
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    signature,
    new TextEncoder().encode(signingInput),
  );
}

async function pkce(): Promise<{ verifier: string; challenge: string }> {
  const verifier = randomToken(32);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: base64url(new Uint8Array(digest)) };
}

async function userSession(email: string, password: string): Promise<string> {
  const res = await fetch(`${AUTH}/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: PUBLISHABLE, "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const body = await json(res);
  if (!res.ok || typeof body["access_token"] !== "string")
    throw new Error(`login falhou: HTTP ${res.status}`);
  return body["access_token"];
}

async function startAuthorization(
  meta: Json,
  clientId: string,
  challenge: string,
  state: string,
): Promise<{ status: number; location: string | null; authorizationId: string | null }> {
  const url = new URL(String(meta["authorization_endpoint"]));
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
    scope: "openid email",
    resource: RESOURCE,
  }).toString();
  const res = await fetch(url, { redirect: "manual" });
  const location = res.headers.get("location");
  const authorizationId = location
    ? new URL(location, SUPABASE_URL).searchParams.get("authorization_id")
    : null;
  return { status: res.status, location, authorizationId };
}

async function consent(
  authorizationId: string,
  session: string,
  action: "approve" | "deny",
): Promise<Json> {
  const res = await fetch(`${AUTH}/oauth/authorizations/${authorizationId}/consent`, {
    method: "POST",
    headers: {
      apikey: PUBLISHABLE,
      authorization: `Bearer ${session}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ action }),
  });
  return { status: res.status, ...(await json(res)) };
}

async function token(
  meta: Json,
  params: Record<string, string>,
): Promise<{ status: number; body: Json }> {
  const res = await fetch(String(meta["token_endpoint"]), {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
  });
  return { status: res.status, body: await json(res) };
}

// 1. Descoberta ---------------------------------------------------------------
const metaRes = await fetch(`${SUPABASE_URL}/.well-known/oauth-authorization-server/auth/v1`);
const meta = await json(metaRes);
r.check(
  "descoberta: metadados do servidor de autorização",
  metaRes.ok,
  `issuer=${String(meta["issuer"])}`,
);
r.check(
  "descoberta: PKCE S256 anunciado (exigido pelo ChatGPT)",
  Array.isArray(meta["code_challenge_methods_supported"]) &&
    (meta["code_challenge_methods_supported"] as string[]).includes("S256"),
);
r.check(
  "descoberta: registration_endpoint (DCR)",
  typeof meta["registration_endpoint"] === "string",
);
r.info(
  "descoberta: CIMD anunciado",
  String(meta["client_id_metadata_document_supported"] ?? "ausente"),
);
r.info(
  "descoberta: iss na resposta de autorização (RFC 9207)",
  String(meta["authorization_response_iss_parameter_supported"] ?? "ausente"),
);
r.info("descoberta: escopos", JSON.stringify(meta["scopes_supported"] ?? "ausente"));

// 2. Registro dinâmico ----------------------------------------------------------
async function registerClient(name: string): Promise<{ status: number; clientId: string }> {
  const res = await fetch(String(meta["registration_endpoint"]), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_name: name,
      redirect_uris: [REDIRECT_URI],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
  });
  const body = await json(res);
  return { status: res.status, clientId: String(body["client_id"] ?? "") };
}

const registered = await registerClient("tcf-poc-oauth-script");
const clientId = registered.clientId;
r.check(
  "DCR: cliente público registrado",
  registered.status < 300 && clientId.length > 0,
  `HTTP ${registered.status}`,
);

// 3. Autorização + consentimento do usuário A ------------------------------------
const session = await userSession(env("POC_USER_A_EMAIL"), env("POC_USER_A_PASSWORD"));
const { verifier, challenge } = await pkce();
const state = randomToken(16);
const auth = await startAuthorization(meta, clientId, challenge, state);
r.check(
  "autorização: redireciona para a tela de consentimento",
  auth.status >= 300 && auth.status < 400 && Boolean(auth.location?.includes("/oauth/consent")),
  `HTTP ${auth.status} → ${auth.location ? new URL(auth.location, SUPABASE_URL).origin : "sem location"}`,
);
if (!auth.authorizationId) r.finish();

const detailsRes = await fetch(`${AUTH}/oauth/authorizations/${auth.authorizationId}`, {
  headers: { apikey: PUBLISHABLE, authorization: `Bearer ${session}` },
});
const details = await json(detailsRes);
r.check(
  "consentimento: detalhes do pedido para o usuário logado",
  detailsRes.ok && (details["client"] as Json | undefined)?.["name"] === "tcf-poc-oauth-script",
  `escopo pedido: ${String(details["scope"])}`,
);

const approved = await consent(String(auth.authorizationId), session, "approve");
const redirectUrl =
  typeof approved["redirect_url"] === "string" ? new URL(approved["redirect_url"]) : null;
const code = redirectUrl?.searchParams.get("code") ?? "";
r.check("consentimento: aprovação devolve código", approved["status"] === 200 && code.length > 0);
r.check("consentimento: state preservado", redirectUrl?.searchParams.get("state") === state);
r.info("consentimento: iss no redirect", redirectUrl?.searchParams.get("iss") ?? "ausente");

// 4. Troca do código --------------------------------------------------------------
const base = {
  grant_type: "authorization_code",
  code,
  redirect_uri: REDIRECT_URI,
  client_id: clientId,
};
const wrong = await token(meta, { ...base, code_verifier: randomToken(32) });
r.check("token: verificador PKCE errado é recusado", wrong.status >= 400, `HTTP ${wrong.status}`);

const issued = await token(meta, { ...base, code_verifier: verifier, resource: RESOURCE });
const accessToken = String(issued.body["access_token"] ?? "");
const refreshToken = String(issued.body["refresh_token"] ?? "");
r.check(
  "token: código + verificador corretos emitem access token",
  issued.status === 200 && accessToken.length > 0,
  `HTTP ${issued.status}`,
);
r.check("token: refresh token emitido", refreshToken.length > 0);

const replay = await token(meta, { ...base, code_verifier: verifier });
r.check("token: código reutilizado é recusado", replay.status >= 400, `HTTP ${replay.status}`);

// 5. Conteúdo e assinatura do token --------------------------------------------------
if (accessToken) {
  const { header, payload } = decodeJwt(accessToken);
  r.info("token: alg/kid", `${String(header["alg"])} / ${header["kid"] ? "presente" : "ausente"}`);
  r.info(
    "token: claims",
    JSON.stringify({
      iss: payload["iss"],
      aud: payload["aud"],
      role: payload["role"],
      client_id: payload["client_id"],
      scope: payload["scope"],
      ttl_s: Number(payload["exp"]) - Number(payload["iat"]),
    }),
  );
  r.check("token: client_id do token é o cliente registrado", payload["client_id"] === clientId);
  const aud = payload["aud"];
  const audList = Array.isArray(aud) ? aud : [aud];
  r.info(
    "token: aud contém o resource pedido (C-1, RFC 8707)",
    audList.includes(RESOURCE) ? "SIM" : `NÃO (aud=${JSON.stringify(aud)})`,
  );

  const jwks = (await (await fetch(`${AUTH}/.well-known/jwks.json`)).json()) as {
    keys: (webcrypto.JsonWebKey & { kid?: string })[];
  };
  r.check("token: assinatura ES256 válida pelo JWKS", await verifyEs256(accessToken, jwks));
  const parts = accessToken.split(".");
  const tamperedPayload = Buffer.from(
    JSON.stringify({ ...payload, sub: "00000000-0000-4000-8000-0000000000bb" }),
  ).toString("base64url");
  r.check(
    "token: payload adulterado (sub trocado) falha na assinatura",
    !(await verifyEs256(`${parts[0]}.${tamperedPayload}.${parts[2]}`, jwks)),
  );

  const userRes = await fetch(`${AUTH}/user`, {
    headers: { apikey: PUBLISHABLE, authorization: `Bearer ${accessToken}` },
  });
  const user = await json(userRes);
  r.check(
    "token: Auth reconhece o titular (usuário A)",
    userRes.ok && user["email"] === env("POC_USER_A_EMAIL"),
  );
}

// 6. Refresh --------------------------------------------------------------------------
if (refreshToken) {
  const refreshed = await token(meta, {
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: clientId,
  });
  r.check(
    "refresh: novo access token emitido",
    refreshed.status === 200 && typeof refreshed.body["access_token"] === "string",
    `HTTP ${refreshed.status}`,
  );
}

// 7. Negação ------------------------------------------------------------------------------
const second = await pkce();
const denyState = randomToken(16);
// Cliente novo: com consentimento já dado, o Supabase aprova sozinho e o pedido some.
const denyClient = await registerClient("tcf-poc-oauth-script-deny");
const auth2 = await startAuthorization(meta, denyClient.clientId, second.challenge, denyState);
if (auth2.authorizationId) {
  // Mesmo caminho da tela: consulta os detalhes (vincula o pedido ao usuário) e depois decide.
  await fetch(`${AUTH}/oauth/authorizations/${auth2.authorizationId}`, {
    headers: { apikey: PUBLISHABLE, authorization: `Bearer ${session}` },
  });
  const denied = await consent(auth2.authorizationId, session, "deny");
  const deniedUrl =
    typeof denied["redirect_url"] === "string" ? new URL(denied["redirect_url"]) : null;
  r.check(
    "negação: redirect com error=access_denied e sem código",
    deniedUrl?.searchParams.get("error") === "access_denied" && !deniedUrl.searchParams.get("code"),
    deniedUrl ? `error=${deniedUrl.searchParams.get("error")}` : `HTTP ${String(denied["status"])}`,
  );
} else {
  r.info("negação", "pulada: consentimento já registrado redirecionou direto (ver relatório)");
}

r.finish();
