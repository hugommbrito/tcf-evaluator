/**
 * COR-04 — coerência do mapeamento das sete seções no contrato de gravação (contagens, conformidade
 * de extensão, avaliação parcial sem enunciado ou documentos, ordem das seções, evidências).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SaveAssessmentPayload } from "./assessment.ts";

type Json = Record<string, any>;
function fixture(name: string): Json {
  const path = fileURLToPath(new URL(`../fixtures/valid/${name}.json`, import.meta.url));
  return structuredClone((JSON.parse(readFileSync(path, "utf8")) as { data: Json }).data);
}
function paths(payload: Json): string[] {
  const r = SaveAssessmentPayload.safeParse(payload);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
}

describe("fixtures completos passam", () => {
  it.each([
    "save-assessment-t1-complete",
    "save-assessment-t2-complete",
    "save-assessment-t3-partial",
  ])("%s", (name) => expect(paths(fixture(name))).toEqual([]));
});

describe("contagens conferidas pela recontagem", () => {
  it("original declarado diferente da recontagem", () => {
    const p = fixture("save-assessment-t1-complete");
    p["assessment"]["word_counts"]["original"] += 1;
    expect(paths(p)).toContain("assessment.word_counts.original");
  });

  it("corrigido e aprimorado também", () => {
    const p = fixture("save-assessment-t1-complete");
    p["assessment"]["word_counts"]["corrected"] = 1;
    p["assessment"]["word_counts"]["improved"] = 1;
    expect(paths(p)).toEqual(
      expect.arrayContaining([
        "assessment.word_counts.corrected",
        "assessment.word_counts.improved",
      ]),
    );
  });

  it("partes da Tâche 3 conferidas; contagem por parte sem fronteiras é recusada", () => {
    const p = fixture("save-assessment-t3-partial");
    p["assessment"]["word_counts"]["original_parts"] = [17, 21];
    expect(paths(p)).toContain("assessment.word_counts.original_parts");
    const q = fixture("save-assessment-t3-partial");
    q["input"]["part_boundaries"] = null;
    expect(paths(q)).toContain("assessment.word_counts.original_parts");
  });
});

describe("conformidade de extensão", () => {
  it("sem o item de extensão total", () => {
    const p = fixture("save-assessment-t1-complete");
    p["assessment"]["compliance"]["items"] = p["assessment"]["compliance"]["items"].filter(
      (i: Json) => i["code"] !== "word_count_total",
    );
    expect(paths(p)).toContain("assessment.compliance.items");
  });

  it("status diferente da contagem (Tâche 2 abaixo de 120 declarada ok)", () => {
    const p = fixture("save-assessment-t3-partial");
    const item = p["assessment"]["compliance"]["items"].find(
      (i: Json) => i["code"] === "word_count_total",
    );
    item["status"] = "ok";
    expect(paths(p)).toContain("assessment.compliance.items");
  });

  it("extensão não respeitada exige risco de A1 non atteint", () => {
    const p = fixture("save-assessment-t3-partial");
    p["assessment"]["compliance"]["risk_a1_not_attained"] = "not_verifiable";
    expect(paths(p)).toContain("assessment.compliance.risk_a1_not_attained");
  });
});

describe("avaliação parcial quando falta material (PED-07)", () => {
  it("sem enunciado não pode ser completa", () => {
    const p = fixture("save-assessment-t1-complete");
    p["input"]["prompt_text"] = null;
    expect(paths(p)).toContain("assessment.status");
  });

  it("Tâche 3 sem os dois documentos não pode ser completa", () => {
    const p = fixture("save-assessment-t3-partial");
    p["input"]["prompt_text"] = "Enunciado sintético.";
    p["input"]["source_documents"] = [{ title: null, text: "Documento sintético único." }];
    p["assessment"]["status"] = "complete";
    expect(paths(p)).toContain("assessment.status");
  });
});

describe("estrutura das seções", () => {
  it("seções fora da ordem canônica", () => {
    const p = fixture("save-assessment-t1-complete");
    p["assessment"]["sections"].reverse();
    expect(paths(p)).toContain("assessment.sections");
  });

  it("avaliação completa exige evidência em cada dimensão", () => {
    const p = fixture("save-assessment-t1-complete");
    p["assessment"]["criteria"][1]["evidence"] = [];
    expect(paths(p)).toContain("assessment.criteria.1.evidence");
  });

  it("referência repetida", () => {
    const p = fixture("save-assessment-t1-complete");
    p["assessment"]["references"].push(p["assessment"]["references"][0]);
    expect(paths(p)).toContain("assessment.references");
  });
});
