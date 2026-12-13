/**
 * Cliente OAuth 2.1 mínimo para os scripts da PoC: obtém um access token do servidor OAuth do
 * Supabase como um cliente MCP faria (descoberta, DCR, PKCE, consentimento do usuário, troca do
 * código), mais uma sessão comum por senha (equivalente ao login do portal) para comparação.
 * O scripts/poc/oauth-flow.ts testa cada etapa em detalhe; aqui só o caminho feliz.
 */
import { base64url, env, randomToken } from "./lib.ts";

const REDIRECT_URI = "http://localhost:8976/callback";
type Json = Record<string, unknown>;

function supabase(): { url: string; auth: string; publishable: string } {
  const url = env("SUPABASE_URL");
  return { url, auth: `${url}/auth/v1`, publishable: env("SUPABASE_PUBLISHABLE_KEY") };
}

async function ok(res: Response, step: string): Promise<Json> {
  const body = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok) throw new Error(`${step}: HTTP ${res.status}`);
  return body;
}

/** Sessão comum por senha (como o login do portal): aud = "authenticated" apenas. */
export async function passwordSession(email: string, password: string): Promise<string> {
  const { auth, publishable } = supabase();
  const res = await fetch(`${auth}/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: publishable, "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return String((await ok(res, "login por senha"))["access_token"]);
}

export type OAuthTokens = {
  accessToken: string;
  refreshToken: string;
  clientId: string;
  tokenUrl: string;
};

/** Access token emitido pelo servidor OAuth para um cliente registrado por DCR. */
export async function oauthAccessToken(
  email: string,
  password: string,
  resource: string,
): Promise<string> {
  return (await oauthTokens(email, password, resource)).accessToken;
}

/** Tokens completos (access + refresh) do fluxo OAuth, para testes de expiração e renovação. */
export async function oauthTokens(
  email: string,
  password: string,
  resource: string,
): Promise<OAuthTokens> {
  const { url, auth, publishable } = supabase();
  const meta = await ok(
    await fetch(`${url}/.well-known/oauth-authorization-server/auth/v1`),
    "descoberta",
  );

  const client = await ok(
    await fetch(String(meta["registration_endpoint"]), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: "tcf-poc-mcp-smoke",
        redirect_uris: [REDIRECT_URI],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      }),
    }),
    "DCR",
  );
  const clientId = String(client["client_id"]);

  const verifier = randomToken(32);
  const challenge = base64url(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))),
  );
  const authorize = new URL(String(meta["authorization_endpoint"]));
  authorize.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: randomToken(16),
    scope: "openid email",
    resource,
  }).toString();
  const redirect = await fetch(authorize, { redirect: "manual" });
  const location = redirect.headers.get("location") ?? "";
  const authorizationId = new URL(location, url).searchParams.get("authorization_id");
  if (!authorizationId)
    throw new Error(`autorização: sem authorization_id (HTTP ${redirect.status})`);

  const session = await passwordSession(email, password);
  const headers = { apikey: publishable, authorization: `Bearer ${session}` };
  await ok(await fetch(`${auth}/oauth/authorizations/${authorizationId}`, { headers }), "detalhes");
  const consent = await ok(
    await fetch(`${auth}/oauth/authorizations/${authorizationId}/consent`, {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ action: "approve" }),
    }),
    "consentimento",
  );
  const code = new URL(String(consent["redirect_url"])).searchParams.get("code") ?? "";

  const tokens = await ok(
    await fetch(String(meta["token_endpoint"]), {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT_URI,
        client_id: clientId,
        code_verifier: verifier,
        resource,
      }),
    }),
    "troca do código",
  );
  return {
    accessToken: String(tokens["access_token"]),
    refreshToken: String(tokens["refresh_token"]),
    clientId,
    tokenUrl: String(meta["token_endpoint"]),
  };
}
