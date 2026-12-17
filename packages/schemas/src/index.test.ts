import { describe, expect, it } from "vitest";
import {
  ERROR_CODES,
  ErrorCode,
  isConfirmedSave,
  OperationStatus,
  RequestId,
  SCHEMA_VERSION,
  ToolError,
} from "./index.ts";

const ID_A = "00000000-0000-4000-8000-000000000001";
const ID_B = "6f1c2d3e-4b5a-4c6d-9e8f-0a1b2c3d4e5f";

describe("SCHEMA_VERSION", () => {
  it("é semver", () => {
    expect(SCHEMA_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe("RequestId", () => {
  it("aceita UUID v4", () => {
    expect(RequestId.safeParse(ID_A).success).toBe(true);
    expect(RequestId.safeParse(ID_B).success).toBe(true);
  });

  it.each(["", "123", "not-a-uuid", "00000000-0000-4000-8000-00000000000Z", 42, null])(
    "recusa %j",
    (value) => {
      expect(RequestId.safeParse(value).success).toBe(false);
    },
  );
});

describe("ErrorCode", () => {
  it("tem os 12 códigos da ARCHITECTURE §7, sem repetição", () => {
    expect(ERROR_CODES).toHaveLength(12);
    expect(new Set(ERROR_CODES).size).toBe(12);
  });

  it("recusa código desconhecido", () => {
    expect(ErrorCode.safeParse("INTERNAL").success).toBe(false);
  });
});

describe("ToolError", () => {
  const valid = { code: "CONSENT_REQUIRED", message: "Ative o armazenamento.", retryable: false };

  it("aceita erro completo", () => {
    expect(ToolError.parse(valid)).toEqual(valid);
  });

  it("recusa campo extra (objeto estrito, ADR-05)", () => {
    expect(ToolError.safeParse({ ...valid, user_id: ID_A }).success).toBe(false);
  });

  it("recusa mensagem vazia ou longa demais", () => {
    expect(ToolError.safeParse({ ...valid, message: "" }).success).toBe(false);
    expect(ToolError.safeParse({ ...valid, message: "x".repeat(501) }).success).toBe(false);
  });

  it("exige retryable booleano", () => {
    expect(ToolError.safeParse({ ...valid, retryable: "false" }).success).toBe(false);
  });
});

describe("isConfirmedSave", () => {
  it("só saved e already_saved confirmam persistência", () => {
    const confirmed = OperationStatus.options.filter(isConfirmedSave);
    expect(confirmed).toEqual(["saved", "already_saved"]);
  });

  it.each(["pending", "rejected", "unknown"] as const)("%s não confirma", (status) => {
    expect(isConfirmedSave(status)).toBe(false);
  });
});
