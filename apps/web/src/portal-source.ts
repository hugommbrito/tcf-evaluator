/**
 * Fonte de dados do portal (TRK-08): as mesmas funções do schema api que o MCP usa, com a sessão
 * própria do titular (RLS do titular; nada de chave privilegiada no navegador). Respostas validadas
 * pelos contratos; o diff das revisões é calculado no navegador (packages/assessment).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { diffWords } from "@tcf/assessment";
import {
  AssessmentDetail,
  DeletionResult,
  ErrorPatternsOutput,
  ListAssessmentsOutput,
  ProgressOutput,
  RevisionsComparison,
  toolErrorFromDb,
} from "@tcf/schemas";
import type { DataSource, DeleteHandlers, Result } from "@tcf/ui";

type Schema<T> = { safeParse(value: unknown): { success: true; data: T } | { success: false } };

export function portalSource(supabase: SupabaseClient): DataSource & Required<DeleteHandlers> {
  async function rpc<T>(
    fn: string,
    args: Record<string, unknown>,
    schema: Schema<T>,
  ): Promise<Result<T>> {
    const { data, error } = await supabase.schema("api").rpc(fn, args);
    if (error) {
      const e = toolErrorFromDb(error);
      return { ok: false, error: { code: e.code, message: e.message } };
    }
    const parsed = schema.safeParse(data);
    return parsed.success
      ? { ok: true, data: parsed.data }
      : {
          ok: false,
          error: {
            code: "TEMPORARILY_UNAVAILABLE",
            message: "Resposta do servidor em formato inesperado.",
          },
        };
  }
  return {
    getProgress: (filters) => rpc("get_progress", { p_filters: filters }, ProgressOutput),
    listAssessments: (filters) =>
      rpc("list_assessments", { p_filters: filters }, ListAssessmentsOutput),
    getAssessment: (id) => rpc("get_assessment", { p_assessment_id: id }, AssessmentDetail),
    getErrorPatterns: (filters) =>
      rpc("get_error_patterns", { p_filters: filters }, ErrorPatternsOutput),
    compareRevisions: async (input) => {
      const r = await rpc(
        "compare_revisions",
        {
          p_production_id: input.production_id,
          p_version_a: input.version_a ?? null,
          p_version_b: input.version_b ?? null,
        },
        RevisionsComparison,
      );
      if (r.ok && r.data.comparison) {
        r.data.comparison.diff = diffWords(
          r.data.comparison.a.original_text,
          r.data.comparison.b.original_text,
        );
      }
      return r;
    },
    onDeleteAssessment: (id) =>
      rpc("delete_assessment", { p_assessment_id: id, p_confirm: true }, DeletionResult),
    onDeleteProduction: (id) =>
      rpc("delete_production", { p_production_id: id, p_confirm: true }, DeletionResult),
  };
}
