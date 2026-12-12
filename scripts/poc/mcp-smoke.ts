/**
 * POC-05 / T0-01 — servidor MCP remoto testado com o cliente oficial (@modelcontextprotocol/client).
 * Cobre também partes de T0-04 (isolamento A/B) e T0-05 (idempotência) pelo caminho MCP.
 *
 * Uso: node scripts/poc/mcp-smoke.ts
 * Requer em .env.local: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, POC_USER_{A,B}_{EMAIL,PASSWORD}.
 * Grava avaliações SINTÉTICAS dos usuários sintéticos A e B no projeto de teste.
 */
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { env, loadEnv, reporter } from "./lib.ts";
import { oauthAccessToken, passwordSession } from "./oauth-client.ts";

loadEnv();
const r = reporter();
const MCP_URL = `${env("SUPABASE_URL")}/functions/v1/mcp`;
const WIDGET_URI = "ui://tcf/poc-v1.html";

type Mode = "legacy" | "auto";

async function connect(token: string | null, mode: Mode = "legacy"): Promise<Client> {
  const client = new Client(
    { name: "tcf-poc-mcp-smoke", version: "0.1.0" },
    { versionNegotiation: { mode } },
  );
  const headers: Record<string, string> = token ? { authorization: `Bearer ${token}` } : {};
  await client.connect(
    new StreamableHTTPClientTransport(new URL(MCP_URL), { requestInit: { headers } }),
  );
  return client;
}

async function rejected(token: string | null): Promise<string | null> {
  try {
    const client = await connect(token);
    await client.listTools();
    await client.close();
    return null;
  } catch (error) {
    // O SDK não expõe o status HTTP na mensagem; o corpo traz o código do @supabase/server.
    const message = String(error instanceof Error ? error.message : error);
    return message.match(/"code":"([A-Z_]+)"/)?.[1] ?? message.slice(0, 120);
  }
}

const A = { email: env("POC_USER_A_EMAIL"), password: env("POC_USER_A_PASSWORD") };
const B = { email: env("POC_USER_B_EMAIL"), password: env("POC_USER_B_PASSWORD") };
const tokenA = await oauthAccessToken(A.email, A.password, MCP_URL);
const tokenB = await oauthAccessToken(B.email, B.password, MCP_URL);

// 1. Autenticação -------------------------------------------------------------------------
const noToken = await rejected(null);
r.check("sem token: conexão recusada", noToken === "MISSING_CREDENTIALS", noToken ?? "aceitou");
const portal = await rejected(await passwordSession(A.email, A.password));
r.check(
  "C-1: token de sessão comum (sem a audiência do MCP) é recusado",
  portal === "INVALID_JWT",
  portal ?? "aceitou",
);

// 2. Descoberta das ferramentas nos dois protocolos ------------------------------------------
for (const mode of ["legacy", "auto"] as const) {
  const client = await connect(tokenA, mode);
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name).sort();
  r.info(`[${mode}] protocolo negociado`, client.getNegotiatedProtocolVersion() ?? "desconhecido");
  r.check(
    `[${mode}] tools/list devolve as duas ferramentas`,
    names.join(",") === "get_test_assessments,save_test_assessment",
    names.join(", "),
  );
  if (mode === "legacy") {
    const save = tools.find((t) => t.name === "save_test_assessment");
    const get = tools.find((t) => t.name === "get_test_assessments");
    r.check(
      "anotações: save é escrita idempotente, get é só leitura",
      save?.annotations?.readOnlyHint === false &&
        save.annotations.idempotentHint === true &&
        get?.annotations?.readOnlyHint === true,
    );
    r.check(
      "inputSchema fechado (sem propriedades extras) e com outputSchema",
      save?.inputSchema["additionalProperties"] === false && Boolean(save.outputSchema),
    );

    // POC-08: widget MCP Apps ligado à ferramenta de consulta.
    const ui = (get?._meta as { ui?: { resourceUri?: string } } | undefined)?.ui;
    r.check(
      "UI: get_test_assessments aponta para o widget",
      ui?.resourceUri === WIDGET_URI,
      ui?.resourceUri,
    );
    const { resources } = await client.listResources();
    r.check(
      "UI: recurso do widget aparece em resources/list",
      resources.some((res) => res.uri === WIDGET_URI),
    );
    const read = await client.readResource({ uri: WIDGET_URI });
    const widget = read.contents[0] as
      | { mimeType?: string; text?: string; _meta?: { ui?: { csp?: Record<string, unknown[]> } } }
      | undefined;
    r.check(
      "UI: recurso é text/html;profile=mcp-app com o widget",
      widget?.mimeType === "text/html;profile=mcp-app" &&
        Boolean(widget.text?.includes("tcf-poc-widget")),
      `${widget?.mimeType}, ${((widget?.text?.length ?? 0) / 1024).toFixed(0)} KiB`,
    );
    const csp = widget?._meta?.ui?.csp;
    r.check(
      "UI: CSP sem domínios externos (widget sem rede)",
      Boolean(csp) && Object.values(csp ?? {}).every((domains) => domains.length === 0),
    );
    r.check(
      "UI: widget sem credenciais nem URL do projeto",
      !/sb_(secret|publishable)_|eyJhbGciOi|\.supabase\.co/.test(widget?.text ?? ""),
    );
  }
  await client.close();
}

// 3. Gravação idempotente (usuário A) ---------------------------------------------------------
const clientA = await connect(tokenA);
const requestId = crypto.randomUUID();
const first = await clientA.callTool({
  name: "save_test_assessment",
  arguments: { request_id: requestId, task: 2, score: 13 },
});
const saved = first.structuredContent as { id?: string; status?: string } | undefined;
r.check(
  "A salva Tâche 2 com 13/20: status saved",
  !first.isError && saved?.status === "saved",
  saved?.status,
);

const again = await clientA.callTool({
  name: "save_test_assessment",
  arguments: { request_id: requestId, task: 2, score: 13 },
});
const repeated = again.structuredContent as { id?: string; status?: string } | undefined;
r.check(
  "repetição com o mesmo request_id: mesmo id, already_saved",
  repeated?.status === "already_saved" && repeated.id === saved?.id,
  repeated?.status,
);

const conflict = await clientA.callTool({
  name: "save_test_assessment",
  arguments: { request_id: requestId, task: 2, score: 14 },
});
const conflictText = JSON.stringify(conflict.content);
r.check(
  "mesmo request_id com outra nota: IDEMPOTENCY_CONFLICT",
  conflict.isError === true && conflictText.includes("IDEMPOTENCY_CONFLICT"),
);

let forgedRejected = false;
try {
  const forged = await clientA.callTool({
    name: "save_test_assessment",
    arguments: {
      request_id: crypto.randomUUID(),
      task: 2,
      score: 13,
      user_id: crypto.randomUUID(),
    },
  });
  forgedRejected = forged.isError === true;
} catch {
  forgedRejected = true;
}
r.check("user_id enviado pelo cliente é rejeitado", forgedRejected);

const listA = await clientA.callTool({ name: "get_test_assessments", arguments: { limit: 50 } });
const itemsA = (listA.structuredContent as { items?: { id: string }[] } | undefined)?.items ?? [];
r.check(
  "fallback textual: get_test_assessments também devolve texto",
  (listA.content as { type: string; text?: string }[]).some(
    (c) => c.type === "text" && Boolean(c.text),
  ),
);
r.check(
  "A lista e encontra o próprio registro",
  itemsA.some((i) => i.id === saved?.id),
  `${itemsA.length} itens`,
);
await clientA.close();

// 4. Isolamento (usuário B) --------------------------------------------------------------------
const clientB = await connect(tokenB);
const listB = await clientB.callTool({ name: "get_test_assessments", arguments: { limit: 50 } });
const itemsB = (listB.structuredContent as { items?: { id: string }[] } | undefined)?.items ?? [];
r.check(
  "B não vê o registro de A",
  !itemsB.some((i) => i.id === saved?.id),
  `${itemsB.length} itens de B`,
);
const sameKey = await clientB.callTool({
  name: "save_test_assessment",
  arguments: { request_id: requestId, task: 3, score: 9 },
});
const savedB = sameKey.structuredContent as { id?: string; status?: string } | undefined;
r.check(
  "B usa o mesmo request_id de A: registro próprio, sem conflito",
  savedB?.status === "saved" && savedB.id !== saved?.id,
  savedB?.status,
);
await clientB.close();

r.finish();
