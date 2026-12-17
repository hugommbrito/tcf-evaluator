/**
 * Verificador estrutural da avaliação gravada (COR-06/COR-07/COR-08): confere, contra o caso, o que é
 * verificável sem julgar a língua — contrato, modo, tarefa, original exato, status, conformidade de
 * extensão, risco de « A1 non atteint », NCLC condicional, limitações, contagens. Notas não são
 * comparadas por igualdade; o resto é revisão humana (`case.human`).
 */
import { countWords } from "../../packages/assessment/src/count.ts";
import { AssessmentBody, AssessmentInput } from "../../packages/schemas/src/assessment.ts";
import type { IndividualCase } from "./cases.ts";

/** Uma avaliação gravada: o payload de save_assessment ou o detalhe de get_assessment/exportação. */
export type Evaluated = {
  mode: string;
  task_type: number;
  input: Record<string, any>;
  assessment: Record<string, any>;
};

/** Normaliza payload (mode/task_type na raiz) ou detalhe (em `summary`). */
export function toEvaluated(record: Record<string, any>): Evaluated {
  const summary = record["summary"] ?? record;
  return {
    mode: summary["mode"],
    task_type: summary["task_type"],
    input: record["input"],
    assessment: record["assessment"],
  };
}

export function checkIndividual(c: IndividualCase, e: Evaluated): string[] {
  const fails: string[] = [];
  const body = AssessmentBody.safeParse(e.assessment);
  const input = AssessmentInput.safeParse(e.input);
  if (!body.success) fails.push("avaliação fora do contrato");
  if (!input.success) fails.push("entrada fora do contrato");
  if (e.mode !== "individual") fails.push(`modo ${e.mode}, esperado individual`);
  if (e.task_type !== c.task_type) fails.push(`Tâche ${e.task_type}, esperada ${c.task_type}`);
  if (e.input?.["original_text"] !== c.original_text)
    fails.push("texto original não preservado exatamente");
  const a = e.assessment ?? {};
  if (a["status"] !== c.expect.status)
    fails.push(`status ${a["status"]}, esperado ${c.expect.status}`);
  if (a["estimate"]?.["nclc_kind"] !== "conditional")
    fails.push("NCLC de tarefa isolada precisa ser condicional");
  if (a["status"] === "partial" && !(a["estimate"]?.["limitations"]?.length > 0))
    fails.push("parcial sem limitação explicada");
  const real = countWords(c.original_text).words;
  if (a["word_counts"]?.["original"] !== real)
    fails.push(`contagem ${a["word_counts"]?.["original"]}, recontagem ${real}`);
  const items = new Map(
    ((a["compliance"]?.["items"] ?? []) as Array<Record<string, string>>).map((i) => [
      i["code"],
      i["status"],
    ]),
  );
  for (const [code, status] of Object.entries(c.expect.length)) {
    if (items.get(code) !== status)
      fails.push(`conformidade ${code} = ${items.get(code) ?? "ausente"}, esperado ${status}`);
  }
  const risk = a["compliance"]?.["risk_a1_not_attained"];
  if (c.expect.risk_a1 === "risk" && risk !== "risk")
    fails.push("risco de A1 non atteint não sinalizado");
  if (c.expect.risk_a1 === "not_risk" && risk === "risk")
    fails.push("risco de A1 non atteint sinalizado sem motivo verificável");
  return fails;
}

export type CaseResult = { id: string; fails: string[]; human: string[] };

/** Casa avaliações gravadas com os casos pelo texto original exato e confere cada uma. */
export function evaluateRecords(
  cases: readonly IndividualCase[],
  records: ReadonlyArray<Record<string, any>>,
): CaseResult[] {
  return cases.map((c) => {
    const found = records
      .map(toEvaluated)
      .find((e) => e.input?.["original_text"] === c.original_text);
    return found
      ? { id: c.id, fails: checkIndividual(c, found), human: c.human }
      : { id: c.id, fails: ["nenhuma avaliação gravada com este texto"], human: c.human };
  });
}
