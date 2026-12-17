/**
 * Escala de notas da FEI e equivalência NCLC do IRCC (COR-03; metodologia §5.1; PRD FR-04/FR-05;
 * ARCHITECTURE §6.2). Conferidas nas cópias privadas em 16/12/2026:
 *   - FEI, Manuel du candidat, versão R (novembro de 2026), p. 25: A1 = 1; A2 = 2–5; B1 = 6–9;
 *     B2 = 10–13; C1 = 14–17; C2 = 18–20. A nota 0 não aparece na grade: « A1 non atteint » por
 *     inferência das pp. 22 e 25 (como na metodologia).
 *   - IRCC, tabela TCF Canada, coluna Expression écrite (versão de 27/05/2026), p. 2: 4–5 → 4, 6 → 5,
 *     7–9 → 6, 10–11 → 7, 12–13 → 8, 14–15 → 9, 16–20 → 10. Notas 0–3: sem equivalência publicada.
 *
 * O serviço não avalia a língua nem inventa nota: só confere se nota, faixa, nível e NCLC enviados
 * pelo Corrector são coerentes entre si e com as tabelas. O banco repete a mesma regra
 * (app.estimate_issue), testada contra a mesma tabela.
 */

/** Versões das tabelas usadas pelas metodologias atuais (NFR-09). */
export const FEI_SCALE_VERSION = "fei-manuel-r-2026-11-p25";
export const IRCC_TABLE_VERSION = "ircc-tcf-canada-ee-2026-05-27-p2";

export type Cefr = "A1_non_atteint" | "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

/** Nível CECRL da nota final de EE /20 (FEI, p. 25). */
export function cefrForScore(score: number): Cefr {
  if (!Number.isInteger(score) || score < 0 || score > 20) throw new RangeError("nota de 0 a 20");
  if (score === 0) return "A1_non_atteint";
  if (score === 1) return "A1";
  if (score <= 5) return "A2";
  if (score <= 9) return "B1";
  if (score <= 13) return "B2";
  if (score <= 17) return "C1";
  return "C2";
}

/** NCLC da nota final de EE (IRCC, p. 2); `null` para 0–3 (sem equivalência publicada). */
export function nclcForScore(score: number): number | null {
  if (!Number.isInteger(score) || score < 0 || score > 20) throw new RangeError("nota de 0 a 20");
  if (score < 4) return null;
  if (score <= 5) return 4;
  if (score === 6) return 5;
  if (score <= 9) return 6;
  if (score <= 11) return 7;
  if (score <= 13) return 8;
  if (score <= 15) return 9;
  return 10;
}

/** Menor nota /20 que corresponde ao NCLC na tabela do IRCC (limiar da meta, TRK-05). */
export function minScoreForNclc(nclc: number): number {
  for (let s = 0; s <= 20; s++) if (nclcForScore(s) === nclc) return s;
  throw new RangeError("NCLC de 4 a 10");
}

export type ScoreRange = { min: number; max: number };

/** Níveis CECRL cobertos por uma faixa de notas. */
export function cefrForRange(range: ScoreRange): Cefr[] {
  const levels: Cefr[] = [];
  for (let s = range.min; s <= range.max; s++) {
    const level = cefrForScore(s);
    if (!levels.includes(level)) levels.push(level);
  }
  return levels;
}

/**
 * NCLC esperado para uma faixa: um ponto se a faixa cai numa categoria só, uma faixa se cruza
 * categorias. Faixa que começa abaixo de 4 não tem projeção (parte dela não tem equivalência).
 */
export function nclcForRange(range: ScoreRange): {
  nclc: number | null;
  nclc_range: ScoreRange | null;
} {
  if (range.min < 4) return { nclc: null, nclc_range: null };
  const low = nclcForScore(range.min) as number;
  const high = nclcForScore(range.max) as number;
  return low === high
    ? { nclc: low, nclc_range: null }
    : { nclc: null, nclc_range: { min: low, max: high } };
}

export type EstimateLike = {
  score: number | null;
  range: ScoreRange | null;
  cefr: string | null;
  nclc: number | null;
  nclc_range: ScoreRange | null;
};

export type EstimateIssue = { path: "cefr" | "nclc" | "nclc_range"; message: string };

const sameRange = (a: ScoreRange | null, b: ScoreRange | null) =>
  a === b || (a !== null && b !== null && a.min === b.min && a.max === b.max);

/**
 * Problemas de coerência de uma estimativa (lista vazia = coerente). Regras:
 *   - nível CECRL informado (diferente de `unknown`) bate com a nota pela grade da FEI; sem nota, está
 *     entre os níveis cobertos pela faixa;
 *   - o NCLC segue a faixa quando há faixa (cruzou categorias → faixa de NCLC, nunca um ponto), senão a
 *     nota; pode ficar nulo (não projetado), mas, se informado, precisa ser o da tabela;
 *   - notas 0–3 e faixas que começam abaixo de 4 não têm NCLC (sem extrapolação);
 *   - sem nota nem faixa não há NCLC.
 */
export function estimateIssues(e: EstimateLike): EstimateIssue[] {
  const issues: EstimateIssue[] = [];
  // Nota ou faixa fora de 0–20 já são recusadas pelo contrato; aqui só a coerência.
  const valid = (n: number) => Number.isInteger(n) && n >= 0 && n <= 20;
  if (
    (e.score !== null && !valid(e.score)) ||
    (e.range !== null && !(valid(e.range.min) && valid(e.range.max) && e.range.min < e.range.max))
  ) {
    return issues;
  }
  const cefr = e.cefr === null || e.cefr === "unknown" ? null : e.cefr;

  if (cefr !== null) {
    if (e.score !== null) {
      const expected = cefrForScore(e.score);
      if (cefr !== expected) {
        issues.push({
          path: "cefr",
          message: `nível ${cefr} não corresponde à nota ${e.score}/20 (grade da FEI: ${expected})`,
        });
      }
    } else if (e.range !== null) {
      const levels = cefrForRange(e.range);
      if (!levels.includes(cefr as Cefr)) {
        issues.push({
          path: "cefr",
          message: `nível ${cefr} fora da faixa ${e.range.min}–${e.range.max}/20 (níveis: ${levels.join(", ")})`,
        });
      }
    }
  }

  if (e.score === null && e.range === null) {
    if (e.nclc !== null || e.nclc_range !== null) {
      issues.push({ path: "nclc", message: "sem nota nem faixa não há projeção NCLC" });
    }
    return issues;
  }

  const expected =
    e.range !== null
      ? nclcForRange(e.range)
      : (() => {
          const n = nclcForScore(e.score as number);
          return { nclc: n, nclc_range: null as ScoreRange | null };
        })();
  const basis = e.range !== null ? `faixa ${e.range.min}–${e.range.max}/20` : `nota ${e.score}/20`;

  if (e.nclc !== null && e.nclc !== expected.nclc) {
    issues.push({
      path: "nclc",
      message:
        expected.nclc !== null
          ? `NCLC ${e.nclc} não corresponde à ${basis} (tabela do IRCC: ${expected.nclc})`
          : expected.nclc_range !== null
            ? `a ${basis} cruza categorias: use nclc_range ${expected.nclc_range.min}–${expected.nclc_range.max}, não um ponto`
            : `a ${basis} não tem equivalência NCLC publicada (notas 0–3)`,
    });
  }
  if (e.nclc_range !== null && !sameRange(e.nclc_range, expected.nclc_range)) {
    issues.push({
      path: "nclc_range",
      message:
        expected.nclc_range !== null
          ? `faixa NCLC ${e.nclc_range.min}–${e.nclc_range.max} não corresponde à ${basis} (tabela do IRCC: ${expected.nclc_range.min}–${expected.nclc_range.max})`
          : expected.nclc !== null
            ? `a ${basis} cai numa só categoria: use nclc ${expected.nclc}`
            : `a ${basis} não tem equivalência NCLC publicada (notas 0–3)`,
    });
  }
  return issues;
}
