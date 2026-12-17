/**
 * TRK-09 — validação da importação antes de qualquer gravação: contrato estrito, versão conhecida,
 * limites, arquivo inválido e request_id repetido. Fixtures sintéticos.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { IMPORT_MAX_RECORDS, outcomeText, parseImportFile } from "./import.ts";

type Json = Record<string, any>;
const fixture = (name: string): Json =>
  structuredClone(
    (
      JSON.parse(
        readFileSync(
          fileURLToPath(
            new URL(`../../../packages/schemas/fixtures/valid/${name}.json`, import.meta.url),
          ),
          "utf8",
        ),
      ) as { data: Json }
    ).data,
  );

describe("importação manual (TRK-09)", () => {
  it("aceita o registro recuperável (um objeto) e uma lista", () => {
    const one = fixture("save-assessment-t1-complete");
    expect(parseImportFile(JSON.stringify(one))).toMatchObject({ ok: true, payloads: [one] });
    const two = {
      ...fixture("save-assessment-t2-complete"),
      request_id: "00000000-0000-4000-8000-0000000000e2",
    };
    const r = parseImportFile(JSON.stringify([one, two]));
    expect(r.ok && r.payloads.length).toBe(2);
  });

  it.each([
    ["titular injetado", { user_id: "00000000-0000-4000-8000-00000000000a" }],
    ["origem injetada", { source_kind: "mcp" }],
    ["papel injetado", { role: "service_role" }],
  ])("recusa %s (contrato estrito)", (_label, extra) => {
    const r = parseImportFile(
      JSON.stringify({ ...fixture("save-assessment-t1-complete"), ...extra }),
    );
    expect(r.ok).toBe(false);
  });

  it("recusa versão de contrato desconhecida", () => {
    const r = parseImportFile(
      JSON.stringify({ ...fixture("save-assessment-t1-complete"), schema_version: "9.9.9" }),
    );
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors[0]).toMatch(/schema_version/);
  });

  it("recusa arquivo inválido, vazio, grande demais ou com registros demais", () => {
    expect(parseImportFile("{nao é json")).toEqual({
      ok: false,
      errors: ["O arquivo não é um JSON válido."],
    });
    expect(parseImportFile("[]")).toEqual({ ok: false, errors: ["Nenhum registro no arquivo."] });
    expect(parseImportFile(`"${"x".repeat(600 * 1024)}"`).ok).toBe(false);
    const many = Array.from({ length: IMPORT_MAX_RECORDS + 1 }, () =>
      fixture("save-assessment-t1-complete"),
    );
    expect(parseImportFile(JSON.stringify(many)).ok).toBe(false);
  });

  it("recusa o mesmo request_id em dois registros", () => {
    const one = fixture("save-assessment-t1-complete");
    const r = parseImportFile(JSON.stringify([one, one]));
    expect(r).toEqual({
      ok: false,
      errors: ["O mesmo request_id aparece em mais de um registro."],
    });
  });

  it("nunca diz salvo sem recibo", () => {
    expect(
      outcomeText({
        request_id: "r",
        status: "not_saved",
        code: "CONSENT_REQUIRED",
        message: "sem consentimento",
      }),
    ).toMatch(/^NÃO salvo/);
    expect(outcomeText({ request_id: "r", status: "already_saved", assessment_id: "a" })).toMatch(
      /nada duplicado/,
    );
  });
});
