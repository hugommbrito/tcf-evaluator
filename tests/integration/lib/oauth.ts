/**
 * Cliente OAuth 2.1 de teste, como um cliente MCP (ChatGPT) faria: descoberta, registro dinâmico (DCR),
 * PKCE S256, consentimento do usuário (as mesmas chamadas da tela de consentimento do apps/web) e troca
 * do código. Revisado a partir do scripts/poc/oauth-client.ts da tag poc-g0. Só contra o stack local.
 */
import { createHash, randomBytes } from "node:crypto";
import { stack, type TestUser } from "./stack.ts";

export const REDIRECT_URI = "http://localhost:8976/callback";

type Json = Record<string, unknown>;

export type OAuthMetadata = {
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint: string;
  code_challenge_methods_supported: string[];
};

export function mcpUrl(): string {
  return `${stack().apiUrl}/functions/v1/mcp`;
}

async function json(response: Response, step: string): Promise<Json> {
  const body = (await response.json().catch(() => ({}))) as Json;
  if (!response.ok) throw new Error(`${step}: HTTP ${response.status}`);
  return body;
}

/** No stack local o Kong serve a descoberta dentro de /auth/v1 (no hospedado, também na raiz). */
export async function discover(): Promise<OAuthMetadata> {
  const response = await fetch(`${stack().apiUrl}/auth/v1/.well-known/oauth-authorization-server`);
  return (await json(response, "descoberta")) as unknown as OAuthMetadata;
}

export async function registerClient(
  meta: OAuthMetadata,
  name = "cliente-de-teste",
): Promise<string> {
  const client = await json(
    await fetch(meta.registration_endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: name,
        redirect_uris: [REDIRECT_URI],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      }),
    }),
    "DCR",
  );
  return String(client["client_id"]);
}

export function pkce(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

/** Inicia a autorização e devolve o authorization_id que a tela de consentimento recebe. */
export async function startAuthorization(
  meta: OAuthMetadata,
  clientId: string,
  challenge: string,
): Promise<string> {
  const authorize = new URL(meta.authorization_endpoint);
  authorize.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: randomBytes(16).toString("base64url"),
    scope: "openid email",
    resource: mcpUrl(),
  }).toString();
  const redirect = await fetch(authorize, { redirect: "manual" });
  const location = redirect.headers.get("location") ?? "";
  const authorizationId = new URL(location, stack().apiUrl).searchParams.get("authorization_id");
  if (!authorizationId)
    throw new Error(`autorização sem authorization_id (HTTP ${redirect.status})`);
  return authorizationId;
}

/** Decisão do usuário, com a sessão própria dele (o que a tela de consentimento faz). */
export async function decide(
  user: TestUser,
  authorizationId: string,
  action: "approve" | "deny",
): Promise<URL> {
  const { apiUrl, publishableKey } = stack();
  const headers = { apikey: publishableKey, authorization: `Bearer ${user.accessToken}` };
  const details = await json(
    await fetch(`${apiUrl}/auth/v1/oauth/authorizations/${authorizationId}`, { headers }),
    "detalhes",
  );
  // Consentimento já dado antes a este cliente: o Supabase devolve o redirect direto.
  if (typeof details["redirect_url"] === "string" && action === "approve") {
    return new URL(details["redirect_url"]);
  }
  const consent = await json(
    await fetch(`${apiUrl}/auth/v1/oauth/authorizations/${authorizationId}/consent`, {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ action }),
    }),
    "consentimento",
  );
  return new URL(String(consent["redirect_url"]));
}

export async function exchangeCode(
  meta: OAuthMetadata,
  clientId: string,
  code: string,
  verifier: string,
): Promise<Response> {
  return fetch(meta.token_endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: REDIRECT_URI,
      client_id: clientId,
      code_verifier: verifier,
      resource: mcpUrl(),
    }),
  });
}

export type OAuthTokens = { accessToken: string; refreshToken: string; clientId: string };

/** Fluxo completo: tokens de um cliente OAuth para o usuário. */
export async function oauthTokens(user: TestUser): Promise<OAuthTokens> {
  const meta = await discover();
  const clientId = await registerClient(meta);
  const { verifier, challenge } = pkce();
  const authorizationId = await startAuthorization(meta, clientId, challenge);
  const redirect = await decide(user, authorizationId, "approve");
  const code = redirect.searchParams.get("code") ?? "";
  const tokens = await json(await exchangeCode(meta, clientId, code, verifier), "troca do código");
  return {
    accessToken: String(tokens["access_token"]),
    refreshToken: String(tokens["refresh_token"]),
    clientId,
  };
}

export async function refresh(tokens: OAuthTokens): Promise<Response> {
  const meta = await discover();
  return fetch(meta.token_endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: tokens.refreshToken,
      client_id: tokens.clientId,
      resource: mcpUrl(),
    }),
  });
}

/** Claims de um JWT (sem verificar: só para conferir o que o servidor emitiu). */
export function claims(token: string): Json {
  return JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()) as Json;
}
