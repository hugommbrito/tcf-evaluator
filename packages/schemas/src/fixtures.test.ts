/**
 * Fixtures sintéticos (BE-02): todo arquivo em fixtures/valid passa no schema indicado e todo arquivo
 * em fixtures/invalid é recusado, com um problema no caminho esperado.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { z } from "zod";
import {
  ListAssessmentsInput,
  SaveAssessmentPayload,
  SaveExamAssessmentPayload,
  SetConsentInput,
  UpdateProfileInput,
} from "./index.ts";

const SCHEMAS: Record<string, z.ZodType> = {
  SaveAssessmentPayload,
  SaveExamAssessmentPayload,
  SetConsentInput,
  UpdateProfileInput,
  ListAssessmentsInput,
};

type Fixture = { schema: string; description: string; expected_path?: string; data: unknown };

const root = fileURLToPath(new URL("../fixtures", import.meta.url));
function load(kind: "valid" | "invalid"): Array<[string, Fixture]> {
  return readdirSync(join(root, kind))
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => [f, JSON.parse(readFileSync(join(root, kind, f), "utf8")) as Fixture]);
}

function schemaOf(fixture: Fixture): z.ZodType {
  const schema = SCHEMAS[fixture.schema];
  if (!schema) throw new Error(`schema desconhecido no fixture: ${fixture.schema}`);
  return schema;
}

describe("fixtures válidos", () => {
  const fixtures = load("valid");
  it("existem", () => expect(fixtures.length).toBeGreaterThanOrEqual(8));

  it.each(fixtures)("%s", (_file, fixture) => {
    const result = schemaOf(fixture).safeParse(fixture.data);
    expect(result.error?.issues ?? []).toEqual([]);
  });
});

describe("fixtures inválidos", () => {
  const fixtures = load("invalid");
  it("existem", () => expect(fixtures.length).toBeGreaterThanOrEqual(15));

  it.each(fixtures)("%s", (_file, fixture) => {
    const result = schemaOf(fixture).safeParse(fixture.data);
    expect(result.success).toBe(false);
    const paths = (result.error?.issues ?? []).map((i) => i.path.join("."));
    expect(paths).toContain(fixture.expected_path ?? "");
  });
});
