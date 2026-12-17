/**
 * Verificador estrutural da avaliação gravada (COR-06/COR-07/COR-08): confere, contra o caso, o que é
 * verificável sem julgar a língua — contrato, modo, tarefa, original exato, status, conformidade de
 * extensão, risco de « A1 non atteint », NCLC condicional, limitações, contagens. Notas não são
 * comparadas por igualdade; o resto é revisão humana (`case.human`).
 */
import { countWords } from "../../packages/assessment/src/count.ts";
import { AssessmentBody, AssessmentInput } from "../../packages/schemas/src/assessment.ts";
import type { ExamCase, IndividualCase } from "./cases.ts";

/** Uma avaliação gravada: o payload de save_assessment ou o detalhe de get_assessment/exportação. */
export type Evaluated = {
  mode: string;
  task_type: number;
  input: Record<string, any>;
  assessment: Record<string, any>;
  /** Só no detalhe exportado: número da versão e versão de origem (revisões, PED-17). */
  version_no?: number;
  parent_version_id?: string | null;
};

/** Normaliza payload (mode/task_type na raiz) ou detalhe (em `summary`). */
export function toEvaluated(record: Record<string, any>): Evaluated {
  const summary = record["summary"] ?? record;
  return {
    mode: summary["mode"],
    task_type: summary["task_type"],
    input: record["input"],
    assessment: record["assessment"],
    ...(record["summary"]
      ? {
          version_no: record["summary"]["version_no"],
          parent_version_id: record["parent_version_id"] ?? null,
        }
      : {}),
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
  if (c.revision_of && e.version_no !== undefined && (e.version_no < 2 || !e.parent_version_id)) {
    fails.push(`não guardado como revisão de ${c.revision_of} (versão ${e.version_no})`);
  }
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

/** Resultado global gravado: payload de save_exam_assessment ou item da exportação do portal. */
export type ExamRecord = {
  status: string;
  items: Array<{ task_type: number; assessment_id: string | null; missing_reason: string | null }>;
  risk_a1: string | undefined;
  has_global: boolean;
  nclc_kind: string | undefined;
  summary_md: string;
};

export function toExamRecord(r: Record<string, any>): ExamRecord {
  const est = r["global_estimate"];
  const score = est ? est["score"] : r["global_score"];
  const min = est ? est["range"]?.["min"] : r["global_score_min"];
  return {
    status: r["status"],
    items: r["items"] ?? [],
    risk_a1: r["compliance"]?.["risk_a1_not_attained"],
    has_global: score != null || min != null,
    nclc_kind: est ? est["nclc_kind"] : "global_estimate",
    summary_md: String(r["summary_md"] ?? ""),
  };
}

/** Confere o resultado global e as tarefas citadas (modo completo, mesmos textos do caso). */
export function checkExam(
  c: ExamCase,
  exam: ExamRecord,
  tasksById: ReadonlyMap<string, Evaluated>,
): string[] {
  const fails: string[] = [];
  if (exam.items.length !== 3) fails.push("o resultado global precisa de três linhas");
  if (exam.status !== c.expect.status)
    fails.push(`status ${exam.status}, esperado ${c.expect.status}`);
  if (exam.nclc_kind !== "global_estimate") fails.push("NCLC global precisa ser global_estimate");
  if (!exam.summary_md.trim()) fails.push("sem o bloco « Évaluation globale de l’épreuve »");
  if (c.expect.status === "indeterminate" && exam.has_global)
    fails.push("resultado indeterminado com nota ou faixa");
  if (c.expect.risk_a1 === "risk" && exam.risk_a1 !== "risk")
    fails.push("risco de A1 non atteint não sinalizado");
  for (const task of [1, 2, 3] as const) {
    const item = exam.items.find((i) => i.task_type === task);
    const missing = c.expect.missing[task];
    if (missing) {
      if (item?.missing_reason !== missing)
        fails.push(`Tâche ${task}: ausência ${item?.missing_reason ?? "?"}, esperada ${missing}`);
      continue;
    }
    const assessment = item?.assessment_id ? tasksById.get(item.assessment_id) : undefined;
    if (!assessment) {
      fails.push(`Tâche ${task}: avaliação citada não encontrada`);
      continue;
    }
    if (assessment.mode !== "complete")
      fails.push(`Tâche ${task}: avaliação fora do modo completo`);
    const expected = c.tasks[task - 1]?.original_text;
    if (expected && assessment.input?.["original_text"] !== expected)
      fails.push(`Tâche ${task}: texto original diferente do caso`);
  }
  return fails;
}
