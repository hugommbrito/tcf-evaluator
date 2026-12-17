/**
 * Casos pedagógicos (COR-06 a COR-08) para o teste no ChatGPT:
 *   node scripts/pedagogy/cli.ts list [ID]        imprime pedido, enunciado, documentos e texto de cada caso
 *   node scripts/pedagogy/cli.ts check <arquivo>  confere a exportação do portal (JSON) contra os casos
 * A conferência automática cobre só o verificável; a lista "revisão humana" de cada caso continua valendo.
 * O arquivo de exportação contém textos do usuário: guarde-o fora do Git (por exemplo, em private/).
 */
import { readFileSync } from "node:fs";
import { EXAM_CASES, INDIVIDUAL_CASES, REGRESSION_CASES } from "./cases.ts";

const SINGLE = [...INDIVIDUAL_CASES, ...REGRESSION_CASES];

import { checkExam, evaluateRecords, toEvaluated, toExamRecord } from "./check.ts";

const [command, arg] = process.argv.slice(2);

if (command === "list") {
  for (const c of SINGLE.filter((x) => !arg || x.id === arg)) {
    console.log(
      `\n=== ${c.id} (${c.ped.join(", ")}) — Tâche ${c.task_type}, pedido em ${c.language} ===`,
    );
    console.log(c.request);
    if (c.revision_of)
      console.log(`(Revisão do caso ${c.revision_of}: envie depois dele, na mesma conta.)`);
    console.log(`Enunciado: ${c.prompt_text ?? "(não fornecido)"}`);
    for (const d of c.source_documents) console.log(`${d.title ?? "Documento"}: ${d.text}`);
    console.log(`Texto:\n${c.original_text}`);
  }
  for (const c of EXAM_CASES.filter((x) => !arg || x.id === arg)) {
    console.log(`\n=== ${c.id} (${c.ped.join(", ")}) — prova completa ===`);
    console.log(c.request);
    c.tasks.forEach((t, i) => {
      if (!t) {
        console.log(`\n[Tâche ${i + 1}: não enviada neste caso]`);
        return;
      }
      console.log(`\n[Tâche ${t.task_type}] Enunciado: ${t.prompt_text}`);
      for (const d of t.source_documents) console.log(`${d.title ?? "Documento"}: ${d.text}`);
      console.log(`Texto:\n${t.original_text}`);
    });
  }
} else if (command === "check" && arg) {
  const data = JSON.parse(readFileSync(arg, "utf8")) as { assessments?: unknown[] } | unknown[];
  const records = (Array.isArray(data) ? data : (data.assessments ?? [])) as Array<
    Record<string, unknown>
  >;
  const results = evaluateRecords(SINGLE, records);
  let failed = 0;
  for (const r of results) {
    console.log(
      `${r.fails.length ? "FALHA" : "OK   "} ${r.id}${r.fails.length ? `: ${r.fails.join("; ")}` : ""}`,
    );
    if (r.fails.length) failed++;
    for (const h of r.human) console.log(`        revisão humana: ${h}`);
  }
  const exams = (
    (Array.isArray(data)
      ? []
      : ((data as { exam_assessments?: unknown[] }).exam_assessments ?? [])) as Array<
      Record<string, unknown>
    >
  ).map(toExamRecord);
  const byId = new Map(
    records.map((r) => [
      String((r["summary"] as Record<string, unknown> | undefined)?.["assessment_id"] ?? ""),
      toEvaluated(r),
    ]),
  );
  for (const c of EXAM_CASES) {
    const texts = c.tasks.map((t) => t?.original_text ?? null);
    const exam = exams.find((e) =>
      texts.every((text, i) => {
        const item = e.items.find((x) => x.task_type === i + 1);
        return (
          text === null ||
          (item?.assessment_id && byId.get(item.assessment_id)?.input?.["original_text"] === text)
        );
      }),
    );
    const fails = exam
      ? checkExam(c, exam, byId)
      : ["nenhum resultado global gravado com estes textos"];
    console.log(
      `${fails.length ? "FALHA" : "OK   "} ${c.id}${fails.length ? `: ${fails.join("; ")}` : ""}`,
    );
    if (fails.length) failed++;
    for (const h of c.human) console.log(`        revisão humana: ${h}`);
  }
  const total = results.length + EXAM_CASES.length;
  console.log(`\n${total - failed}/${total} casos sem falha verificável.`);
  process.exit(failed ? 1 : 0);
} else {
  console.error("uso: node scripts/pedagogy/cli.ts list [ID] | check <exportação.json>");
  process.exit(2);
}
