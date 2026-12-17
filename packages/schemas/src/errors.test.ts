import { describe, expect, it } from "vitest";
import { ToolError } from "./core.ts";
import { toolError, toolErrorFromDb } from "./errors.ts";

describe("toolErrorFromDb", () => {
  it("usa o código estável e o detalhe da função do banco", () => {
    const e = toolErrorFromDb({ code: "PT403", message: "FORBIDDEN", details: "Só pelo portal." });
    expect(e).toEqual({ code: "FORBIDDEN", message: "Só pelo portal.", retryable: false });
  });

  it("sem detalhe, usa a mensagem padrão do código", () => {
    expect(toolErrorFromDb({ code: "PT401", message: "UNAUTHENTICATED" }).message).toMatch(
      /conecte/,
    );
  });

  it("RLS negada sem código nosso vira FORBIDDEN, sem repassar a mensagem interna", () => {
    const e = toolErrorFromDb({
      code: "42501",
      message: 'new row violates row-level security policy for table "assessments"',
    });
    expect(e.code).toBe("FORBIDDEN");
    expect(e.message).not.toMatch(/assessments/);
  });

  it("token rejeitado pela Data API vira UNAUTHENTICATED", () => {
    expect(toolErrorFromDb({ code: "PGRST303", message: "JWT expired" }).code).toBe(
      "UNAUTHENTICATED",
    );
  });

  it("erro desconhecido vira TEMPORARILY_UNAVAILABLE genérico e retentável", () => {
    const e = toolErrorFromDb({ code: "XX000", message: "internal: relation app.x at line 3" });
    expect(e).toEqual(toolError("TEMPORARILY_UNAVAILABLE"));
    expect(e.retryable).toBe(true);
    expect(e.message).not.toMatch(/relation/);
  });

  it("mensagem não confunde texto livre com código (case e espaços)", () => {
    expect(toolErrorFromDb({ code: "P0001", message: "forbidden" }).code).toBe(
      "TEMPORARILY_UNAVAILABLE",
    );
  });

  it("sempre respeita o contrato ToolError (mensagem ≤ 500)", () => {
    const e = toolErrorFromDb({
      code: "PT422",
      message: "VALIDATION_ERROR",
      details: "x".repeat(900),
    });
    expect(ToolError.safeParse(e).success).toBe(true);
  });
});
