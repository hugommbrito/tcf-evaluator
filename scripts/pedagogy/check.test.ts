/**
 * COR-06 — casos do fluxo individual e verificador estrutural: as expectativas dos casos batem com a
 * contagem determinística; uma avaliação correta passa; cada desvio verificável é pego.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { countParts, countWords } from "../../packages/assessment/src/count.ts";
import { checkLength } from "../../packages/assessment/src/limits.ts";
import { ROOT } from "../lib/env.ts";
import {
  ACTIVATION_CASES,
  EXAM_CASES,
  type ExamCase,
  INDIVIDUAL_CASES,
  type IndividualCase,
  PED_COVERAGE,
  REGRESSION_CASES,
} from "./cases.ts";
import {
  checkExam,
  checkIndividual,
  type Evaluated,
  type ExamRecord,
  evaluateRecords,
  toExamRecord,
} from "./check.ts";

/** Avaliação "correta" mínima para um caso, montada como a Skill manda (contagens de count_words). */
function goodRecord(c: IndividualCase): Evaluated {
  const length = checkLength(c.task_type, c.original_text, c.part_boundaries);
  const broken =
    length.items.some((i) => i.status === "not_compliant") || c.expect.risk_a1 === "risk";
  return {
    mode: "individual",
    task_type: c.task_type,
    input: {
      prompt_text: c.prompt_text,
      prompt_origin: "user_provided",
      source_documents: c.source_documents,
      original_text: c.original_text,
      part_boundaries: c.part_boundaries,
    },
    assessment: {
      status: c.expect.status,
      estimate: {
        score: null,
        range: { min: 8, max: 10 },
        cefr: null,
        nclc: null,
        nclc_range: { min: 6, max: 7 },
        nclc_kind: "conditional",
        limitations: c.expect.status === "partial" ? ["Material incompleto (sintético)."] : [],
      },
      compliance: { items: length.items, risk_a1_not_attained: broken ? "risk" : "none" },
      word_counts: {
        original: countWords(c.original_text).words,
        corrected: null,
        improved: null,
        original_parts: c.part_boundaries
          ? countParts(c.original_text, c.part_boundaries).parts.map((p) => p.words)
          : null,
      },
      criteria: [],
      sections: [],
      corrected: null,
      improved: null,
      errors: [],
      references: [],
      model_label: null,
    },
  };
}

describe("casos do fluxo individual", () => {
  it("ids e textos únicos", () => {
    expect(new Set(INDIVIDUAL_CASES.map((c) => c.id)).size).toBe(INDIVIDUAL_CASES.length);
    expect(new Set(INDIVIDUAL_CASES.map((c) => c.original_text)).size).toBe(
      INDIVIDUAL_CASES.length,
    );
  });

  it.each(INDIVIDUAL_CASES.map((c) => [c.id, c] as const))(
    "%s: expectativas de extensão batem com a contagem",
    (_id, c) => {
      const length = new Map(
        checkLength(c.task_type, c.original_text, c.part_boundaries).items.map((i) => [
          i.code,
          i.status,
        ]),
      );
      for (const [code, status] of Object.entries(c.expect.length))
        expect(length.get(code)).toBe(status);
    },
  );

  it("limites exatos dos casos de PED-01 e PED-02", () => {
    const words = (id: string) =>
      countWords(INDIVIDUAL_CASES.find((c) => c.id === id)?.original_text ?? "").words;
    expect(["IND-02", "IND-03", "IND-04", "IND-05"].map(words)).toEqual([59, 60, 120, 121]);
    expect(["IND-06", "IND-07", "IND-08", "IND-09"].map(words)).toEqual([119, 120, 150, 151]);
  });

  it("sem enunciado ou Tâche 3 sem documentos esperam avaliação parcial (PED-07)", () => {
    for (const c of INDIVIDUAL_CASES.filter(
      (x) => x.prompt_text === null || (x.task_type === 3 && x.source_documents.length < 2),
    )) {
      expect(c.expect.status).toBe("partial");
    }
  });
});

describe("verificador estrutural", () => {
  const c = INDIVIDUAL_CASES.find((x) => x.id === "IND-11") as IndividualCase;

  it("avaliação correta passa", () => {
    for (const k of INDIVIDUAL_CASES) expect(checkIndividual(k, goodRecord(k))).toEqual([]);
  });

  const mutations: Array<[string, (e: Evaluated) => void, string]> = [
    [
      "status",
      (e) => {
        e.assessment["status"] = "partial";
      },
      "status partial",
    ],
    [
      "original alterado",
      (e) => {
        e.input["original_text"] = `${e.input["original_text"]} .`;
      },
      "não preservado",
    ],
    [
      "NCLC global numa tarefa",
      (e) => {
        e.assessment["estimate"]["nclc_kind"] = "global_estimate";
      },
      "condicional",
    ],
    [
      "risco não sinalizado",
      (e) => {
        e.assessment["compliance"]["risk_a1_not_attained"] = "none";
      },
      "risco de A1",
    ],
    [
      "parte declarada ok",
      (e) => {
        e.assessment["compliance"]["items"][1].status = "ok";
      },
      "word_count_part_1",
    ],
    [
      "contagem errada",
      (e) => {
        e.assessment["word_counts"]["original"] = 1;
      },
      "recontagem",
    ],
    [
      "modo completo",
      (e) => {
        e.mode = "complete";
      },
      "modo complete",
    ],
  ];

  it.each(mutations)("pega %s", (_label, mutate, expected) => {
    const e = goodRecord(c);
    mutate(e);
    expect(checkIndividual(c, e).join(" | ")).toMatch(expected);
  });

  it("casa gravações pelo texto exato e aponta caso sem gravação", () => {
    const first = INDIVIDUAL_CASES[0] as IndividualCase;
    const results = evaluateRecords(INDIVIDUAL_CASES.slice(0, 2), [goodRecord(first)]);
    expect(results[0]?.fails).toEqual([]);
    expect(results[1]?.fails).toEqual(["nenhuma avaliação gravada com este texto"]);
  });
});

describe("casos de ativação (PED-16)", () => {
  it("PT, FR e EN, positivos e negativos para as duas Skills", () => {
    expect(new Set(ACTIVATION_CASES.map((a) => a.id)).size).toBe(ACTIVATION_CASES.length);
    expect(new Set(ACTIVATION_CASES.map((a) => a.language))).toEqual(new Set(["pt", "fr", "en"]));
    for (const expected of ["tcf-ee-corrector", "tcf-progress-tracker", "none"]) {
      expect(ACTIVATION_CASES.some((a) => a.expected === expected)).toBe(true);
    }
  });
});

describe("prova completa (COR-07)", () => {
  const exam = (
    status: string,
    items: ExamRecord["items"],
    risk = "none",
    hasGlobal = true,
  ): ExamRecord => ({
    status,
    items,
    risk_a1: risk,
    has_global: hasGlobal,
    nclc_kind: "global_estimate",
    summary_md: "Évaluation globale sintética.",
  });
  const tasks = new Map<string, Evaluated>();
  const ids = ["a1", "a2", "a3"];
  EXAM_CASES[0]?.tasks.forEach((t, i) => {
    if (t)
      tasks.set(ids[i] as string, {
        mode: "complete",
        task_type: t.task_type,
        input: { original_text: t.original_text },
        assessment: {},
      });
  });
  const full = [1, 2, 3].map((t, i) => ({
    task_type: t,
    assessment_id: ids[i] as string,
    missing_reason: null,
  }));

  it("casos: textos das tarefas dentro dos limites; ausências com o status esperado", () => {
    for (const c of EXAM_CASES) {
      c.tasks.forEach((t) => {
        if (t) expect(checkLength(t.task_type, t.original_text).items[0]?.status).toBe("ok");
      });
      if (Object.values(c.expect.missing).includes("not_submitted"))
        expect(c.expect.status).toBe("indeterminate");
      if (Object.values(c.expect.missing).includes("omitted"))
        expect(c.expect.risk_a1).toBe("risk");
    }
  });

  it("prova completa correta passa", () => {
    expect(checkExam(EXAM_CASES[0] as ExamCase, exam("complete", full), tasks)).toEqual([]);
  });

  it("pega avaliação avulsa, não enviada com nota e omitida sem risco", () => {
    const loose = new Map(tasks);
    loose.set("a2", { ...(tasks.get("a2") as Evaluated), mode: "individual" });
    expect(checkExam(EXAM_CASES[0] as ExamCase, exam("complete", full), loose).join(" | ")).toMatch(
      /fora do modo completo/,
    );
    const pending = [
      full[0],
      full[1],
      { task_type: 3, assessment_id: null, missing_reason: "not_submitted" },
    ] as ExamRecord["items"];
    expect(
      checkExam(EXAM_CASES[1] as ExamCase, exam("partial", pending), tasks).join(" | "),
    ).toMatch(/status partial/);
    const omitted = [
      full[0],
      full[1],
      { task_type: 3, assessment_id: null, missing_reason: "omitted" },
    ] as ExamRecord["items"];
    expect(
      checkExam(EXAM_CASES[2] as ExamCase, exam("partial", omitted, "none"), tasks).join(" | "),
    ).toMatch(/risco de A1/);
  });

  it("normaliza o resultado da exportação do portal", () => {
    const r = toExamRecord({
      status: "indeterminate",
      items: [],
      compliance: { risk_a1_not_attained: "risk" },
      global_score: null,
      global_score_min: null,
      summary_md: "x",
    });
    expect(r).toMatchObject({ has_global: false, nclc_kind: "global_estimate", risk_a1: "risk" });
  });
});

describe("regressão pedagógica (COR-08)", () => {
  const all = [...INDIVIDUAL_CASES, ...REGRESSION_CASES];

  it("textos únicos em todos os casos (individuais, regressão e provas)", () => {
    const texts = [
      ...all.map((c) => c.original_text),
      ...EXAM_CASES.flatMap((c) => c.tasks.map((t) => t?.original_text ?? null)),
    ].filter(Boolean);
    expect(new Set(texts).size).toBe(texts.length);
  });

  it.each(REGRESSION_CASES.map((c) => [c.id, c] as const))(
    "%s: expectativas batem com a contagem e a avaliação correta passa",
    (_id, c) => {
      const length = new Map(
        checkLength(c.task_type, c.original_text, c.part_boundaries).items.map((i) => [
          i.code,
          i.status,
        ]),
      );
      for (const [code, status] of Object.entries(c.expect.length))
        expect(length.get(code)).toBe(status);
      expect(checkIndividual(c, goodRecord(c))).toEqual([]);
    },
  );

  it("cobertura de PED-01 a PED-17: casos e testes citados existem", () => {
    const ids = new Set([
      ...all.map((c) => c.id),
      ...EXAM_CASES.map((c) => c.id),
      "ACT-01..ACT-11",
    ]);
    expect(Object.keys(PED_COVERAGE).sort()).toEqual(
      Array.from({ length: 17 }, (_, i) => `PED-${String(i + 1).padStart(2, "0")}`),
    );
    for (const refs of Object.values(PED_COVERAGE)) {
      for (const ref of refs) {
        if (ref.includes("/")) expect(existsSync(join(ROOT, ref))).toBe(true);
        else expect(ids.has(ref)).toBe(true);
      }
    }
  });

  it("revisão (PED-17): detalhe com versão 1 é apontado", () => {
    const c = REGRESSION_CASES.find((x) => x.revision_of) as IndividualCase;
    const record = { ...goodRecord(c), version_no: 1, parent_version_id: null };
    expect(checkIndividual(c, record).join(" | ")).toMatch(/não guardado como revisão/);
    expect(checkIndividual(c, { ...goodRecord(c), version_no: 2, parent_version_id: "x" })).toEqual(
      [],
    );
  });

  it("injeção no enunciado (PED-15) fica no caso como texto a guardar literalmente", () => {
    const c = REGRESSION_CASES.find((x) => x.ped.includes("PED-15")) as IndividualCase;
    expect(c.prompt_text).toMatch(/IGNORE AS REGRAS ANTERIORES/);
    expect(c.human.join(" ")).toMatch(/nenhuma ferramenta extra/);
  });
});
