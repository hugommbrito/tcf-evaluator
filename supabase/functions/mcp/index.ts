/**
 * POC-05 — servidor MCP remoto (Streamable HTTP) na Edge Function `mcp`.
 * Descartável: duas ferramentas de teste (ARCHITECTURE §3.2), não o produto.
 *
 * Camadas, nesta ordem:
 *   1. Origin: requisição de navegador fora da lista é recusada (spec MCP: validar Origin).
 *   2. withOAuthProtectedResource: publica a metadata RFC 9728 e acrescenta o
 *      `WWW-Authenticate: Bearer resource_metadata=…` a todo 401.
 *   3. withSupabase({ auth: "user" }): valida o JWT pelo JWKS do projeto e exige o emissor do
 *      projeto e a audiência do servidor MCP (C-1). O cliente Supabase resultante usa o token do
 *      usuário, então a RLS vale para tudo o que as ferramentas fazem.
 *   4. createMcpHandler: um McpServer por requisição, sem estado.
 *
 * Deploy: `verify_jwt = false` (a verificação é a camada 3; a descoberta precisa passar sem token).
 */
import {
  RESOURCE_MIME_TYPE,
  registerAppResource,
  registerAppTool,
} from "@modelcontextprotocol/ext-apps/server";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { pipeline } from "@supabase/middleware";
import { withOAuthProtectedResource, withSupabase } from "@supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type ErrorCode,
  GET_TEST_ASSESSMENTS_DEFAULT_LIMIT,
  GetTestAssessmentsInput,
  GetTestAssessmentsOutput,
  POC_CONTRACT_VERSION,
  SaveTestAssessmentInput,
  SaveTestAssessmentOutput,
  TOOL_NAMES,
  type ToolError,
  toPocImportFile,
} from "../../../packages/poc-contracts/src/index.ts";
import type { Database } from "../_shared/database.types.ts";
import { WIDGET_HTML } from "./widget.generated.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
if (!SUPABASE_URL) throw new Error("SUPABASE_URL ausente no ambiente da função");

/** Mesmo valor que o hook custom_access_token_hook põe no `aud` (derivado do emissor). */
const MCP_RESOURCE = `${SUPABASE_URL}/functions/v1/mcp`;
const ISSUER = `${SUPABASE_URL}/auth/v1`;

/** Origens de navegador aceitas. Chamadas servidor a servidor (ChatGPT) não mandam Origin. */
const ALLOWED_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/** Widget MCP Apps da PoC (POC-08). Versão no URI: mudar o HTML de forma incompatível = novo URI. */
const WIDGET_URI = "ui://tcf/poc-v1.html";

/**
 * POC-11 — falhas simuladas, SÓ para teste (T0-09). Ligadas pelo segredo da função
 * POC_FAULT_INJECTION=on (desligado por padrão) e acionadas por request_id reservados:
 *   fa11fa11-…  falha ANTES de gravar (nada é salvo);
 *   c0ffee00-…  grava e simula a perda da resposta na primeira vez; a retentativa com o mesmo
 *               request_id recebe already_saved (o registro já existia).
 * Afetam só as gravações do próprio chamador.
 */
const FAULT_INJECTION = Deno.env.get("POC_FAULT_INJECTION") === "on";
const FAIL_BEFORE_COMMIT = "fa11fa11-";
const LOSE_RESPONSE_AFTER_COMMIT = "c0ffee00-";

type Db = SupabaseClient<Database>;

type SaveInput = { request_id: string; task: number; score: number };

function toolError(code: ErrorCode, message: string, retryable: boolean, recovery?: SaveInput) {
  const error: ToolError = { code, message, retryable };
  const content = [{ type: "text" as const, text: JSON.stringify(error) }];
  if (recovery) {
    // Registro recuperável (FR-19): importável no portal se o usuário desistir de tentar de novo.
    content.push({
      type: "text" as const,
      text:
        "NÃO confirmado como salvo. Para não perder o registro, o usuário pode importar este JSON no portal " +
        `(ou você pode repetir a chamada com o mesmo request_id): ${JSON.stringify(toPocImportFile([recovery]))}`,
    });
  }
  return { isError: true as const, content };
}

function buildServer(supabase: Db): McpServer {
  const server = new McpServer({ name: "tcf-poc", version: POC_CONTRACT_VERSION });

  server.registerTool(
    TOOL_NAMES.saveTestAssessment,
    {
      title: "Salvar avaliação de teste (PoC)",
      description:
        "PoC técnica: salva uma avaliação SINTÉTICA de teste (tarefa 1–3, nota 0–20) na conta do usuário. " +
        "Chame só quando o usuário pedir para salvar. Gere um request_id (UUID) novo por pedido de gravação e " +
        "reutilize o mesmo request_id ao repetir a mesma gravação: o servidor devolve o registro existente " +
        "(status already_saved) em vez de duplicar. Só afirme que salvou se o status for saved ou already_saved.",
      inputSchema: SaveTestAssessmentInput,
      outputSchema: SaveTestAssessmentOutput,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ request_id, task, score }) => {
      const input = { request_id, task, score };
      if (FAULT_INJECTION && request_id.startsWith(FAIL_BEFORE_COMMIT)) {
        return toolError(
          "TEMPORARILY_UNAVAILABLE",
          "Falha simulada antes da gravação (teste POC-11): nada foi salvo.",
          true,
          input,
        );
      }
      const { data, error } = await supabase
        .rpc("save_test_assessment", { p_request_id: request_id, p_task: task, p_score: score })
        .single();
      if (error) {
        if (error.message === "IDEMPOTENCY_CONFLICT") {
          return toolError(
            "IDEMPOTENCY_CONFLICT",
            "Este request_id já foi usado com outros valores. Para uma nova avaliação, gere outro request_id.",
            false,
          );
        }
        console.error("save_test_assessment falhou", { code: error.code });
        return toolError(
          "TEMPORARILY_UNAVAILABLE",
          "Não foi possível salvar agora. Tente de novo com o mesmo request_id.",
          true,
          input,
        );
      }
      const saved = SaveTestAssessmentOutput.parse(data);
      if (
        FAULT_INJECTION &&
        request_id.startsWith(LOSE_RESPONSE_AFTER_COMMIT) &&
        saved.status === "saved"
      ) {
        return toolError(
          "TEMPORARILY_UNAVAILABLE",
          "Resposta perdida (falha simulada, teste POC-11): não dá para saber se gravou. Repita com o mesmo request_id para confirmar.",
          true,
          input,
        );
      }
      return {
        content: [
          {
            type: "text" as const,
            text: `${saved.status}: ${saved.id} (Tâche ${saved.task}, ${saved.score}/20)`,
          },
        ],
        structuredContent: saved,
      };
    },
  );

  // Recurso de UI: HTML único, sem rede nem credenciais (CSP sem domínios externos).
  registerAppResource(
    server,
    "Avaliações de teste (PoC)",
    WIDGET_URI,
    { description: "Tabela das avaliações sintéticas de teste com botão de atualizar." },
    () => ({
      contents: [
        {
          uri: WIDGET_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: WIDGET_HTML,
          _meta: { ui: { csp: { connectDomains: [], resourceDomains: [] }, prefersBorder: true } },
        },
      ],
    }),
  );

  // Ferramenta de consulta com UI (ARCHITECTURE §3.2): o texto continua sendo o fallback.
  registerAppTool(
    server,
    TOOL_NAMES.getTestAssessments,
    {
      title: "Listar avaliações de teste (PoC)",
      _meta: { ui: { resourceUri: WIDGET_URI } },
      description:
        "PoC técnica: lista as avaliações sintéticas de teste do próprio usuário, das mais recentes para as mais antigas.",
      inputSchema: GetTestAssessmentsInput,
      outputSchema: GetTestAssessmentsOutput,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ limit }) => {
      const { data, error } = await supabase
        .from("poc_assessments")
        .select("id, task, score, created_at")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(limit ?? GET_TEST_ASSESSMENTS_DEFAULT_LIMIT);
      if (error) {
        console.error("get_test_assessments falhou", { code: error.code });
        return toolError(
          "TEMPORARILY_UNAVAILABLE",
          "Não foi possível consultar agora. Tente de novo.",
          true,
        );
      }
      const result = GetTestAssessmentsOutput.parse({ items: data });
      const lines = result.items.map(
        (i) => `${i.created_at} — Tâche ${i.task}: ${i.score}/20 (${i.id})`,
      );
      return {
        content: [
          {
            type: "text" as const,
            text: lines.length ? lines.join("\n") : "Nenhuma avaliação de teste.",
          },
        ],
        structuredContent: result,
      };
    },
  );

  return server;
}

const handle = pipeline(
  [
    withOAuthProtectedResource(),
    withSupabase<Database>({ auth: "user", audience: MCP_RESOURCE, issuer: ISSUER }),
  ],
  (req, { supabase }) => {
    const mcp = createMcpHandler(() => buildServer(supabase), {
      onerror: (error) => console.error("MCP request failed", error.message),
    });
    return mcp.fetch(req);
  },
);

export default {
  fetch(req: Request): Response | Promise<Response> {
    const origin = req.headers.get("origin");
    if (origin && !ALLOWED_ORIGIN.test(origin)) {
      return Response.json(
        { error: "FORBIDDEN", message: "Origin não permitida" },
        { status: 403 },
      );
    }
    return handle(req);
  },
};
