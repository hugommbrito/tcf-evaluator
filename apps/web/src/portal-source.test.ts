import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { portalSource } from "./portal-source.ts";

/** Cliente falso: grava as chamadas e devolve a resposta configurada por função. */
function fake(
  responses: Record<
    string,
    { data?: unknown; error?: { code: string; message: string; details: string } }
  >,
) {
  const calls: Array<[string, Record<string, unknown>]> = [];
  const client = {
    schema: (name: string) => {
      expect(name).toBe("api");
      return {
        rpc: async (fn: string, args: Record<string, unknown>) => {
          calls.push([fn, args]);
          return { data: responses[fn]?.data ?? null, error: responses[fn]?.error ?? null };
        },
      };
    },
  } as unknown as SupabaseClient;
  return { client, calls };
}

const snap = (n: number, text: string) => ({
  version_id: `00000000-0000-4000-8000-00000000000${n}`,
  version_no: n,
  parent_version_id: null,
  created_at: "2026-12-10T10:00:00Z",
  original_text: text,
  assessment: null,
});

describe("fonte de dados do portal (TRK-08)", () => {
  it("chama as funções do schema api com a sessão própria e acrescenta o diff", async () => {
    const { client, calls } = fake({
      compare_revisions: {
        data: {
          production_id: "00000000-0000-4000-8000-000000000009",
          task_type: 2,
          versions: [],
          comparison: {
            a: snap(1, "Texte un."),
            b: snap(2, "Texte deux."),
            methodology_differs: false,
          },
        },
      },
    });
    const r = await portalSource(client).compareRevisions({
      production_id: "00000000-0000-4000-8000-000000000009",
    });
    expect(calls).toEqual([
      [
        "compare_revisions",
        {
          p_production_id: "00000000-0000-4000-8000-000000000009",
          p_version_a: null,
          p_version_b: null,
        },
      ],
    ]);
    expect(
      r.ok && r.data.comparison?.diff?.some((d) => d.op === "insert" && d.text === "deux."),
    ).toBe(true);
  });

  it("erro do banco vira o código estável; exclusão manda confirm: true", async () => {
    const { client, calls } = fake({
      delete_assessment: {
        error: {
          code: "PT404",
          message: "NOT_FOUND",
          details: "avaliação não encontrada nesta conta",
        },
      },
    });
    const r = await portalSource(client).onDeleteAssessment("00000000-0000-4000-8000-000000000001");
    expect(r).toEqual({
      ok: false,
      error: { code: "NOT_FOUND", message: "avaliação não encontrada nesta conta" },
    });
    expect(calls[0]?.[1]).toEqual({
      p_assessment_id: "00000000-0000-4000-8000-000000000001",
      p_confirm: true,
    });
  });

  it("resposta fora do contrato não chega aos componentes", async () => {
    const { client } = fake({ get_progress: { data: { inesperado: true } } });
    expect(await portalSource(client).getProgress({})).toMatchObject({
      ok: false,
      error: { code: "TEMPORARILY_UNAVAILABLE" },
    });
  });
});
