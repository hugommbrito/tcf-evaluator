/**
 * Fonte de dados do widget (TRK-07): cada consulta é uma ferramenta MCP chamada pelo host
 * (`app.callServerTool`), com o token que só o host tem. O widget não faz rede nem guarda credenciais.
 * Respostas validadas pelos mesmos contratos do servidor; erro vira texto, nunca exceção na tela.
 */

import {
  AssessmentDetail,
  ErrorPatternsOutput,
  ListAssessmentsOutput,
  ProgressOutput,
  RevisionsComparison,
} from "@tcf/schemas";
import type { DataSource, Result, UiError } from "@tcf/ui";

export type ToolCallResult = {
  isError?: boolean | undefined;
  structuredContent?: unknown;
  /** Itens de conteúdo do SDK (texto, imagem, recurso…): só o texto interessa aqui. */
  content?: ReadonlyArray<unknown> | undefined;
};
export type CallTool = (name: string, args: Record<string, unknown>) => Promise<ToolCallResult>;

type Schema<T> = { safeParse(value: unknown): { success: true; data: T } | { success: false } };

function toolErrorOf(result: ToolCallResult): UiError {
  const text = (result.content ?? [])
    .map((c) => (typeof c === "object" && c !== null && "text" in c ? String(c.text) : ""))
    .join(" ");
  const code = text.match(/"code":"([A-Z_]+)"/)?.[1] ?? "TEMPORARILY_UNAVAILABLE";
  const message = text.match(/"message":"([^"]+)"/)?.[1] ?? "A consulta falhou no servidor.";
  return { code, message };
}

export function createToolSource(call: CallTool): DataSource {
  async function run<T>(
    name: string,
    args: Record<string, unknown>,
    schema: Schema<T>,
  ): Promise<Result<T>> {
    try {
      const result = await call(name, args);
      if (result.isError) return { ok: false, error: toolErrorOf(result) };
      const parsed = schema.safeParse(result.structuredContent);
      return parsed.success
        ? { ok: true, data: parsed.data }
        : {
            ok: false,
            error: {
              code: "TEMPORARILY_UNAVAILABLE",
              message: "Resposta do servidor em formato inesperado.",
            },
          };
    } catch {
      return {
        ok: false,
        error: {
          code: "TEMPORARILY_UNAVAILABLE",
          message: "Não foi possível falar com o servidor agora.",
        },
      };
    }
  }
  return {
    getProgress: (filters) => run("get_progress", filters, ProgressOutput),
    listAssessments: (filters) => run("list_assessments", filters, ListAssessmentsOutput),
    getAssessment: (id) => run("get_assessment", { assessment_id: id }, AssessmentDetail),
    compareRevisions: (input) => run("compare_revisions", input, RevisionsComparison),
    getErrorPatterns: (filters) => run("get_error_patterns", filters, ErrorPatternsOutput),
  };
}
