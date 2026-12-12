import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  ERROR_CODES,
  GetTestAssessmentsInput,
  POC_IMPORT_MAX_RECORDS,
  PocImportFile,
  SaveTestAssessmentInput,
  SaveTestAssessmentOutput,
  ToolError,
  toPocImportFile,
} from "./index.ts";

// UUIDs sintéticos — nenhum dado real (NFR-04).
const REQUEST_ID = "00000000-0000-4000-8000-000000000001";
const ROW_ID = "00000000-0000-4000-8000-0000000000aa";

describe("save_test_assessment — entrada", () => {
  it("aceita o payload mínimo da PoC (Tâche 2, 13/20)", () => {
    expect(SaveTestAssessmentInput.parse({ request_id: REQUEST_ID, task: 2, score: 13 })).toEqual({
      request_id: REQUEST_ID,
      task: 2,
      score: 13,
    });
  });

  it.each([1, 2, 3])("aceita Tâche %i", (task) => {
    expect(
      SaveTestAssessmentInput.safeParse({ request_id: REQUEST_ID, task, score: 10 }).success,
    ).toBe(true);
  });

  it.each([0, 4, 2.5, "2", null])("rejeita tarefa inválida %s", (task) => {
    expect(
      SaveTestAssessmentInput.safeParse({ request_id: REQUEST_ID, task, score: 10 }).success,
    ).toBe(false);
  });

  it.each([0, 20])("aceita nota no limite inclusivo %i", (score) => {
    expect(
      SaveTestAssessmentInput.safeParse({ request_id: REQUEST_ID, task: 1, score }).success,
    ).toBe(true);
  });

  it.each([-1, 21, 12.5, "13"])("rejeita nota inválida %s", (score) => {
    expect(
      SaveTestAssessmentInput.safeParse({ request_id: REQUEST_ID, task: 1, score }).success,
    ).toBe(false);
  });

  it("rejeita user_id vindo do cliente/modelo (ADR-05)", () => {
    const forged = {
      request_id: REQUEST_ID,
      task: 2,
      score: 13,
      user_id: "00000000-0000-4000-8000-0000000000bb",
    };
    expect(SaveTestAssessmentInput.safeParse(forged).success).toBe(false);
  });

  it.each(["", "abc", "00000000-0000-0000-0000-00000000000Z"])(
    "rejeita request_id malformado %j",
    (request_id) => {
      expect(SaveTestAssessmentInput.safeParse({ request_id, task: 2, score: 13 }).success).toBe(
        false,
      );
    },
  );
});

describe("save_test_assessment — saída", () => {
  it("aceita timestamptz do Postgres com microssegundos e offset", () => {
    const row = {
      id: ROW_ID,
      task: 2,
      score: 13,
      created_at: "2026-12-12T17:07:06.123456+00:00",
      status: "saved",
    };
    expect(SaveTestAssessmentOutput.safeParse(row).success).toBe(true);
  });

  it("só aceita saved ou already_saved como status", () => {
    const base = { id: ROW_ID, task: 2, score: 13, created_at: "2026-12-12T17:07:06Z" };
    expect(SaveTestAssessmentOutput.safeParse({ ...base, status: "already_saved" }).success).toBe(
      true,
    );
    expect(SaveTestAssessmentOutput.safeParse({ ...base, status: "pending" }).success).toBe(false);
  });
});

describe("get_test_assessments — entrada", () => {
  it("aceita sem limit", () => {
    expect(GetTestAssessmentsInput.safeParse({}).success).toBe(true);
  });

  it.each([1, 50])("aceita limit %i", (limit) => {
    expect(GetTestAssessmentsInput.safeParse({ limit }).success).toBe(true);
  });

  it.each([0, 51, 1.5])("rejeita limit %s", (limit) => {
    expect(GetTestAssessmentsInput.safeParse({ limit }).success).toBe(false);
  });

  it("rejeita filtro por user_id", () => {
    expect(GetTestAssessmentsInput.safeParse({ user_id: ROW_ID }).success).toBe(false);
  });
});

describe("erros e JSON Schema", () => {
  it("tem exatamente os códigos de erro da arquitetura §7", () => {
    expect(new Set(ERROR_CODES).size).toBe(ERROR_CODES.length);
    expect(ERROR_CODES).toHaveLength(12);
    expect(
      ToolError.safeParse({ code: "IDEMPOTENCY_CONFLICT", message: "x", retryable: false }).success,
    ).toBe(true);
    expect(ToolError.safeParse({ code: "TEAPOT", message: "x", retryable: false }).success).toBe(
      false,
    );
  });

  it("gera inputSchema MCP fechado (sem propriedades extras)", () => {
    const schema = z.toJSONSchema(SaveTestAssessmentInput);
    expect(schema).toMatchObject({
      type: "object",
      additionalProperties: false,
      required: ["request_id", "task", "score"],
    });
  });
});

describe("importação manual (POC-12)", () => {
  const record = { request_id: REQUEST_ID, task: 2, score: 13 };

  it("aceita arquivo versionado com registros válidos", () => {
    expect(
      PocImportFile.safeParse({ schema_version: "poc-import-0.1", records: [record] }).success,
    ).toBe(true);
  });

  it.each([
    ["versão desconhecida", { schema_version: "poc-import-9", records: [record] }],
    ["sem registros", { schema_version: "poc-import-0.1", records: [] }],
    [
      "campo extra no topo (owner)",
      { schema_version: "poc-import-0.1", records: [record], owner: ROW_ID },
    ],
    [
      "registro com user_id",
      { schema_version: "poc-import-0.1", records: [{ ...record, user_id: ROW_ID }] },
    ],
    [
      "registro com source",
      { schema_version: "poc-import-0.1", records: [{ ...record, source: "mcp" }] },
    ],
    [
      "registro com created_at",
      {
        schema_version: "poc-import-0.1",
        records: [{ ...record, created_at: "2000-01-01T00:00:00Z" }],
      },
    ],
    [
      "nota fora do limite",
      { schema_version: "poc-import-0.1", records: [{ ...record, score: 21 }] },
    ],
  ])("rejeita %s", (_label, file) => {
    expect(PocImportFile.safeParse(file).success).toBe(false);
  });

  it("rejeita mais de 50 registros", () => {
    const records = Array.from({ length: POC_IMPORT_MAX_RECORDS + 1 }, (_, i) => ({
      ...record,
      request_id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    }));
    expect(PocImportFile.safeParse({ schema_version: "poc-import-0.1", records }).success).toBe(
      false,
    );
  });

  it("exportação gera arquivo que a importação aceita (ida e volta)", () => {
    const exported = toPocImportFile([{ ...record }]);
    expect(PocImportFile.parse(exported)).toEqual(exported);
  });
});
