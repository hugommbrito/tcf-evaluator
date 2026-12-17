import { describe, expect, it } from "vitest";
import { type CallTool, createToolSource } from "./tool-source.ts";

const progress = {
  versions: "first",
  task_series: [],
  global_series: { points: [], count: 0, scored_count: 0, truncated: false },
  methodology_versions: [],
  target: {
    target_nclc: null,
    threshold_score: null,
    exam_date: null,
    days_until_exam: null,
    status: "no_target",
    distance: null,
    latest_global: null,
  },
};

describe("fonte de dados do widget (TRK-07)", () => {
  it("chama a ferramenta pelo host e valida a resposta pelo contrato", async () => {
    const calls: Array<[string, Record<string, unknown>]> = [];
    const call: CallTool = async (name, args) => {
      calls.push([name, args]);
      return { structuredContent: progress };
    };
    const r = await createToolSource(call).getProgress({ versions: "first" });
    expect(r).toEqual({ ok: true, data: progress });
    expect(calls).toEqual([["get_progress", { versions: "first" }]]);
  });

  it("erro da ferramenta vira código e mensagem; nunca exceção", async () => {
    const call: CallTool = async () => ({
      isError: true,
      content: [
        {
          type: "text",
          text: '{"code":"NOT_FOUND","message":"Registro não encontrado.","retryable":false}',
        },
      ],
    });
    expect(await createToolSource(call).getAssessment("x")).toEqual({
      ok: false,
      error: { code: "NOT_FOUND", message: "Registro não encontrado." },
    });
  });

  it("resposta fora do contrato e falha do host viram erro temporário", async () => {
    const bad: CallTool = async () => ({ structuredContent: { inesperado: true } });
    expect((await createToolSource(bad).getProgress({})).ok).toBe(false);
    const broken: CallTool = async () => {
      throw new Error("host indisponível");
    };
    const r = await createToolSource(broken).getErrorPatterns({});
    expect(r).toMatchObject({ ok: false, error: { code: "TEMPORARILY_UNAVAILABLE" } });
  });
});
