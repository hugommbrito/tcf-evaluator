/**
 * Servidor MCP do produto (Streamable HTTP, sem estado) na Edge Function `mcp` — ADR-15.
 *
 * Camadas, nesta ordem:
 *   1. Origin: requisição de navegador fora da lista é recusada (spec MCP). Chamadas servidor a
 *      servidor (ChatGPT) não mandam Origin. Tamanho do corpo limitado (S-08).
 *   2. withOAuthProtectedResource: metadata RFC 9728 e `WWW-Authenticate: Bearer resource_metadata=…`
 *      em todo 401.
 *   3. withSupabase({ auth: "user" }): JWT validado pelo JWKS do projeto, com emissor do projeto e
 *      audiência do MCP (ADR-14): sessão comum do portal é recusada. O cliente resultante usa o token
 *      do usuário, então tudo passa pelas funções do schema api com a RLS do titular.
 *   4. createMcpHandler: um McpServer por requisição.
 *
 * Deploy com `verify_jwt = false` (a descoberta OAuth precisa passar sem token; a camada 3 valida).
 */
import { createMcpHandler } from "@modelcontextprotocol/server";
import { pipeline } from "@supabase/middleware";
import { withOAuthProtectedResource, withSupabase } from "@supabase/server";
import { LIMITS, toolError } from "../../../packages/schemas/src/index.ts";
import { log } from "./log.ts";
import { buildServer } from "./server.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
if (!SUPABASE_URL) throw new Error("SUPABASE_URL ausente no ambiente da função");

/**
 * Origem pública do projeto. No hospedado é a própria SUPABASE_URL. No stack local, a função enxerga o
 * gateway interno e a origem pública vem de MCP_PUBLIC_URL (supabase/config.jsonc).
 */
const PUBLIC_URL = (Deno.env.get("MCP_PUBLIC_URL") || SUPABASE_URL).replace(/\/$/, "");
/** Mesmo valor que o hook app.custom_access_token_hook põe no `aud` (derivado do emissor). */
const MCP_RESOURCE = `${PUBLIC_URL}/functions/v1/mcp`;
const ISSUER = `${PUBLIC_URL}/auth/v1`;

/** Página da conta, indicada quando falta consentimento de armazenamento. */
const PORTAL_URL = Deno.env.get("PORTAL_URL") || null;

/** Origens de navegador aceitas (ex.: Inspector local). Vazio = nenhuma. */
const ALLOWED_ORIGINS = new Set(
  (Deno.env.get("MCP_ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
);

const handle = pipeline(
  [
    withOAuthProtectedResource({ resourceServer: MCP_RESOURCE, authorizationServer: ISSUER }),
    withSupabase({ auth: "user", audience: MCP_RESOURCE, issuer: ISSUER }),
  ],
  (req, { supabase }) => {
    const correlationId = req.headers.get(CORRELATION_HEADER);
    const mcp = createMcpHandler(() => buildServer(supabase, PORTAL_URL, correlationId), {
      // Só a classe do erro: a mensagem pode conter trecho da entrada (S-07).
      onerror: (error) =>
        log("error", "mcp_error", { correlation_id: correlationId, kind: error.name }),
    });
    return mcp.fetch(req);
  },
);

const CORRELATION_HEADER = "x-correlation-id";

function reject(
  status: number,
  code: "FORBIDDEN" | "VALIDATION_ERROR",
  message: string,
  correlationId: string,
): Response {
  return Response.json(
    { ...toolError(code, message), correlation_id: correlationId },
    { status, headers: { [CORRELATION_HEADER]: correlationId } },
  );
}

/** Devolve a resposta com o identificador da requisição no cabeçalho. */
function withCorrelation(response: Response, correlationId: string): Response {
  const headers = new Headers(response.headers);
  headers.set(CORRELATION_HEADER, correlationId);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(req: Request): Promise<Response> {
    // Um id por requisição, gerado aqui (um valor vindo do cliente é substituído).
    const correlationId = crypto.randomUUID();
    const started = performance.now();
    const origin = req.headers.get("origin");
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      log("warn", "origin_rejected", { correlation_id: correlationId });
      return reject(403, "FORBIDDEN", "Origin não permitida", correlationId);
    }
    const declared = Number(req.headers.get("content-length") ?? "0");
    if (declared > LIMITS.requestBytes) {
      log("warn", "body_too_large", { correlation_id: correlationId, bytes: declared });
      return reject(413, "VALIDATION_ERROR", "Requisição grande demais", correlationId);
    }
    const body = req.body ? await req.arrayBuffer() : null;
    if (body && body.byteLength > LIMITS.requestBytes) {
      log("warn", "body_too_large", { correlation_id: correlationId, bytes: body.byteLength });
      return reject(413, "VALIDATION_ERROR", "Requisição grande demais", correlationId);
    }
    const headers = new Headers(req.headers);
    headers.set(CORRELATION_HEADER, correlationId);
    const request = new Request(req.url, { method: req.method, headers, body });
    const response = await handle(request);
    log("info", "request", {
      correlation_id: correlationId,
      status: response.status,
      latency_ms: Math.round(performance.now() - started),
    });
    return withCorrelation(response, correlationId);
  },
};
