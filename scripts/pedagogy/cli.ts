/**
 * Casos pedagógicos (COR-06 a COR-08) para o teste no ChatGPT:
 *   node scripts/pedagogy/cli.ts list [ID]        imprime pedido, enunciado, documentos e texto de cada caso
 *   node scripts/pedagogy/cli.ts check <arquivo>  confere a exportação do portal (JSON) contra os casos
 * A conferência automática cobre só o verificável; a lista "revisão humana" de cada caso continua valendo.
 * O arquivo de exportação contém textos do usuário: guarde-o fora do Git (por exemplo, em private/).
 */
import { readFileSync } from "node:fs";
import { INDIVIDUAL_CASES } from "./cases.ts";
import { evaluateRecords } from "./check.ts";

const [command, arg] = process.argv.slice(2);

if (command === "list") {
  for (const c of INDIVIDUAL_CASES.filter((x) => !arg || x.id === arg)) {
    console.log(
      `\n=== ${c.id} (${c.ped.join(", ")}) — Tâche ${c.task_type}, pedido em ${c.language} ===`,
    );
    console.log(c.request);
    console.log(`Enunciado: ${c.prompt_text ?? "(não fornecido)"}`);
    for (const d of c.source_documents) console.log(`${d.title ?? "Documento"}: ${d.text}`);
    console.log(`Texto:\n${c.original_text}`);
  }
} else if (command === "check" && arg) {
  const data = JSON.parse(readFileSync(arg, "utf8")) as { assessments?: unknown[] } | unknown[];
  const records = (Array.isArray(data) ? data : (data.assessments ?? [])) as Array<
    Record<string, unknown>
  >;
  const results = evaluateRecords(INDIVIDUAL_CASES, records);
  let failed = 0;
  for (const r of results) {
    console.log(
      `${r.fails.length ? "FALHA" : "OK   "} ${r.id}${r.fails.length ? `: ${r.fails.join("; ")}` : ""}`,
    );
    if (r.fails.length) failed++;
    for (const h of r.human) console.log(`        revisão humana: ${h}`);
  }
  console.log(`\n${results.length - failed}/${results.length} casos sem falha verificável.`);
  process.exit(failed ? 1 : 0);
} else {
  console.error("uso: node scripts/pedagogy/cli.ts list [ID] | check <exportação.json>");
  process.exit(2);
}
