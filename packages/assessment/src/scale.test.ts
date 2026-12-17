/**
 * COR-03 — escala FEI × CECRL × NCLC (PED-13, PED-14) e conferência cruzada com a tabela da
 * metodologia redistribuível (a mesma fonte que o Corrector lê).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  cefrForRange,
  cefrForScore,
  type EstimateLike,
  estimateIssues,
  minScoreForNclc,
  nclcForRange,
  nclcForScore,
} from "./scale.ts";

const estimate = (e: Partial<EstimateLike>): EstimateLike => ({
  score: null,
  range: null,
  cefr: null,
  nclc: null,
  nclc_range: null,
  ...e,
});

describe("tabela IRCC (PED-13)", () => {
  it.each([
    [3, null],
    [4, 4],
    [5, 4],
    [6, 5],
    [7, 6],
    [9, 6],
    [10, 7],
    [11, 7],
    [12, 8],
    [13, 8],
    [14, 9],
    [15, 9],
    [16, 10],
    [20, 10],
  ])("nota %i → NCLC %s", (score, nclc) => expect(nclcForScore(score)).toBe(nclc));

  it("0–3 sem equivalência; NCLC 10 é a maior categoria", () => {
    expect([0, 1, 2, 3].map(nclcForScore)).toEqual([null, null, null, null]);
    expect(Math.max(...Array.from({ length: 21 }, (_, s) => nclcForScore(s) ?? 0))).toBe(10);
  });

  it("recusa nota fora de 0–20 ou não inteira", () => {
    expect(() => nclcForScore(21)).toThrow(RangeError);
    expect(() => cefrForScore(7.5)).toThrow(RangeError);
  });
});

describe("grade da FEI", () => {
  it("níveis por nota", () => {
    expect(Array.from({ length: 21 }, (_, s) => cefrForScore(s))).toEqual([
      "A1_non_atteint",
      "A1",
      ...Array(4).fill("A2"),
      ...Array(4).fill("B1"),
      ...Array(4).fill("B2"),
      ...Array(4).fill("C1"),
      ...Array(3).fill("C2"),
    ]);
  });

  it("confere com a tabela da metodologia (§5.1)", () => {
    const path = fileURLToPath(
      new URL(
        "../../../plugin/skills/tcf-ee-corrector/references/assessment-methodology.md",
        import.meta.url,
      ),
    );
    const text = readFileSync(path, "utf8");
    const rows = [
      ...text.matchAll(
        /^\| (\d+)(?:–(\d+))? \| (A1 non atteint|A1|A2|B1|B2|C1|C2)\b[^|]*\| ([^|]+)\|$/gm,
      ),
    ];
    expect(rows).toHaveLength(11);
    const seen = new Set<number>();
    for (const [, from, to, level, nclc] of rows) {
      for (let s = Number(from); s <= Number(to ?? from); s++) {
        seen.add(s);
        expect(cefrForScore(s)).toBe(String(level).replace(" non atteint", "_non_atteint"));
        const n = String(nclc).trim();
        expect(nclcForScore(s)).toBe(/^\d+$/.test(n) ? Number(n) : null);
      }
    }
    expect(seen.size).toBe(21);
  });
});

describe("limiar da meta NCLC (TRK-05)", () => {
  it("menor nota de cada NCLC", () => {
    expect([4, 5, 6, 7, 8, 9, 10].map(minScoreForNclc)).toEqual([4, 6, 7, 10, 12, 14, 16]);
    expect(() => minScoreForNclc(3)).toThrow(RangeError);
  });
});

describe("faixas (PED-14)", () => {
  it("11–12 cruza 7–8: faixa de NCLC, nunca um ponto", () => {
    expect(nclcForRange({ min: 11, max: 12 })).toEqual({
      nclc: null,
      nclc_range: { min: 7, max: 8 },
    });
    expect(cefrForRange({ min: 11, max: 12 })).toEqual(["B2"]);
  });

  it("faixa dentro de uma categoria vira ponto; abaixo de 4 não projeta", () => {
    expect(nclcForRange({ min: 10, max: 11 })).toEqual({ nclc: 7, nclc_range: null });
    expect(nclcForRange({ min: 3, max: 5 })).toEqual({ nclc: null, nclc_range: null });
    expect(cefrForRange({ min: 9, max: 10 })).toEqual(["B1", "B2"]);
  });
});

describe("coerência da estimativa", () => {
  it("aceita estimativas coerentes e incompletas (nível ou NCLC não informados)", () => {
    expect(estimateIssues(estimate({ score: 12, cefr: "B2", nclc: 8 }))).toEqual([]);
    expect(estimateIssues(estimate({ score: 12 }))).toEqual([]);
    expect(estimateIssues(estimate({ score: 12, cefr: "unknown" }))).toEqual([]);
    expect(estimateIssues(estimate({ score: 3, cefr: "A2" }))).toEqual([]);
    expect(estimateIssues(estimate({ score: 0, cefr: "A1_non_atteint" }))).toEqual([]);
    expect(
      estimateIssues(
        estimate({
          score: 12,
          range: { min: 11, max: 12 },
          cefr: "B2",
          nclc_range: { min: 7, max: 8 },
        }),
      ),
    ).toEqual([]);
    expect(
      estimateIssues(
        estimate({ range: { min: 9, max: 10 }, cefr: "B1", nclc_range: { min: 6, max: 7 } }),
      ),
    ).toEqual([]);
    expect(estimateIssues(estimate({ cefr: "B1" }))).toEqual([]);
  });

  it("nível que não bate com a nota", () => {
    expect(estimateIssues(estimate({ score: 12, cefr: "B1", nclc: 8 }))).toEqual([
      { path: "cefr", message: "nível B1 não corresponde à nota 12/20 (grade da FEI: B2)" },
    ]);
    expect(estimateIssues(estimate({ score: 1, cefr: "A1_non_atteint" }))[0]?.path).toBe("cefr");
    expect(estimateIssues(estimate({ range: { min: 9, max: 10 }, cefr: "C1" }))[0]?.path).toBe(
      "cefr",
    );
  });

  it("NCLC errado, ponto em faixa que cruza categorias e faixa em categoria única", () => {
    expect(estimateIssues(estimate({ score: 12, nclc: 7 }))[0]?.message).toMatch(
      /tabela do IRCC: 8/,
    );
    expect(estimateIssues(estimate({ range: { min: 11, max: 12 }, nclc: 8 }))[0]?.message).toMatch(
      /use nclc_range 7–8/,
    );
    expect(
      estimateIssues(estimate({ range: { min: 10, max: 11 }, nclc_range: { min: 7, max: 8 } }))[0]
        ?.message,
    ).toMatch(/use nclc 7/);
  });

  it("sem extrapolação para 0–3 e sem NCLC sem nota nem faixa", () => {
    expect(estimateIssues(estimate({ score: 3, nclc: 4 }))[0]?.message).toMatch(/0–3/);
    expect(estimateIssues(estimate({ range: { min: 3, max: 5 }, nclc: 4 }))[0]?.path).toBe("nclc");
    expect(estimateIssues(estimate({ nclc: 7 }))).toEqual([
      { path: "nclc", message: "sem nota nem faixa não há projeção NCLC" },
    ]);
  });
});
