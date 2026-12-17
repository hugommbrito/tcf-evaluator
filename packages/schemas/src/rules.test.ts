/** Regras pontuais dos contratos que os fixtures não cobrem um a um (BE-02). */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  MarkedText,
  ProfileView,
  Receipt,
  SaveAssessmentPayload,
  SaveExamAssessmentPayload,
  ScoreRange,
  Span,
  TaskEstimate,
} from "./index.ts";

function fixture(name: string): Record<string, unknown> {
  const path = fileURLToPath(new URL(`../fixtures/valid/${name}.json`, import.meta.url));
  return structuredClone(
    (JSON.parse(readFileSync(path, "utf8")) as { data: Record<string, unknown> }).data,
  );
}

describe("faixas e trechos", () => {
  it("faixa exige min < max", () => {
    expect(ScoreRange.safeParse({ min: 12, max: 12 }).success).toBe(false);
    expect(ScoreRange.safeParse({ min: 11, max: 12 }).success).toBe(true);
  });

  it("trecho exige start < end", () => {
    expect(Span.safeParse({ start: 3, end: 3 }).success).toBe(false);
  });

  it("marcação não passa do fim do texto", () => {
    expect(MarkedText.safeParse({ text: "abc", highlights: [{ start: 1, end: 4 }] }).success).toBe(
      false,
    );
  });
});

describe("estimativa", () => {
  const base = {
    score: 12,
    range: null,
    cefr: "B1",
    nclc: 8,
    nclc_range: null,
    nclc_kind: "conditional",
    limitations: [],
  };

  it("não aceita nclc e faixa de nclc juntos", () => {
    expect(TaskEstimate.safeParse({ ...base, nclc_range: { min: 7, max: 8 } }).success).toBe(false);
  });

  it("tarefa isolada só aceita NCLC condicional", () => {
    expect(TaskEstimate.safeParse({ ...base, nclc_kind: "global_estimate" }).success).toBe(false);
  });
});

describe("SaveAssessmentPayload", () => {
  it("recusa texto original só com espaços", () => {
    const p = fixture("save-assessment-t2-complete");
    (p["input"] as Record<string, unknown>)["original_text"] = "   \n\t ";
    expect(SaveAssessmentPayload.safeParse(p).success).toBe(false);
  });

  it("recusa partes sobrepostas na Tâche 3", () => {
    const p = fixture("save-assessment-t3-partial");
    (p["input"] as Record<string, unknown>)["part_boundaries"] = [
      { start: 0, end: 50 },
      { start: 40, end: 80 },
    ];
    const paths = SaveAssessmentPayload.safeParse(p).error?.issues.map((i) => i.path.join("."));
    expect(paths).toContain("input.part_boundaries");
  });

  it("recusa seção repetida", () => {
    const p = fixture("save-assessment-t2-complete");
    const a = p["assessment"] as { sections: unknown[] };
    a.sections = [...a.sections, a.sections[1]];
    expect(SaveAssessmentPayload.safeParse(p).success).toBe(false);
  });

  it("recusa seção (exceto a original) sem conteúdo", () => {
    const p = fixture("save-assessment-t2-complete");
    const a = p["assessment"] as { sections: Array<{ id: string; content_md: string | null }> };
    a.sections = a.sections.map((s) => (s.id === "suggestions" ? { ...s, content_md: null } : s));
    expect(SaveAssessmentPayload.safeParse(p).success).toBe(false);
  });

  it("recusa avaliação parcial sem limitação", () => {
    const p = fixture("save-assessment-t3-partial");
    const a = p["assessment"] as { estimate: { limitations: string[] } };
    a.estimate.limitations = [];
    expect(SaveAssessmentPayload.safeParse(p).success).toBe(false);
  });
});

describe("SaveExamAssessmentPayload", () => {
  it("recusa a mesma avaliação em duas tarefas", () => {
    const p = fixture("save-exam-assessment-indeterminate");
    const items = p["items"] as Array<Record<string, unknown>>;
    items[1] = { ...items[1], assessment_id: items[0]?.["assessment_id"] };
    expect(SaveExamAssessmentPayload.safeParse(p).success).toBe(false);
  });

  it("recusa resultado indeterminado com nota", () => {
    const p = fixture("save-exam-assessment-indeterminate");
    (p["global_estimate"] as Record<string, unknown>)["score"] = 10;
    expect(SaveExamAssessmentPayload.safeParse(p).success).toBe(false);
  });
});

describe("saídas", () => {
  it("recibo exige status confirmado e resultado da operação certa", () => {
    const receipt = {
      operation: "save_assessment",
      request_id: "00000000-0000-4000-8000-0000000000a1",
      status: "saved",
      created_at: "2026-12-16T20:00:00.123456+00:00",
      result: {
        production_id: "00000000-0000-4000-8000-0000000000b1",
        version_id: "00000000-0000-4000-8000-0000000000c1",
        version_no: 1,
        assessment_id: "00000000-0000-4000-8000-0000000000d1",
      },
    };
    expect(Receipt.safeParse(receipt).success).toBe(true);
    expect(Receipt.safeParse({ ...receipt, status: "pending" }).success).toBe(false);
    expect(Receipt.safeParse({ ...receipt, operation: "save_exam_assessment" }).success).toBe(
      false,
    );
  });

  it("perfil traz os dois consentimentos", () => {
    const view = {
      profile: { locale: "pt-BR", target_nclc: null, exam_date: null, updated_at: null },
      consents: [
        { purpose: "storage", granted: false, policy_version: null, recorded_at: null },
        { purpose: "analytics", granted: false, policy_version: null, recorded_at: null },
      ],
    };
    expect(ProfileView.safeParse(view).success).toBe(true);
    expect(ProfileView.safeParse({ ...view, consents: view.consents.slice(0, 1) }).success).toBe(
      false,
    );
  });
});
