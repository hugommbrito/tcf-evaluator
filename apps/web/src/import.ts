/**
 * Importação manual de registros (TRK-09; FR-18/FR-19; ARCHITECTURE §6.2): o "registro recuperável" que
 * o Corrector entrega quando uma gravação não é confirmada é o próprio payload de `save_assessment`.
 * Aqui: validação completa ANTES de qualquer gravação (contrato estrito: sem titular, origem, papel ou
 * campo desconhecido; versão de contrato conhecida; limites de tamanho e quantidade; request_id único no
 * arquivo). A gravação usa a sessão própria: o banco marca `manual_import` (ADR-16) e a idempotência por
 * request_id evita duplicar numa reimportação. Nada atesta autoria ou autenticidade da avaliação.
 */
import { SaveAssessmentPayload } from "@tcf/schemas";

export const IMPORT_MAX_BYTES = 512 * 1024;
export const IMPORT_MAX_RECORDS = 20;

export type ParsedImport =
  | { ok: true; payloads: SaveAssessmentPayload[] }
  | { ok: false; errors: string[] };

function describeIssues(
  index: number,
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
): string[] {
  return issues.slice(0, 5).map((i) => {
    const path = i.path.map(String).join(".") || "(registro)";
    return `Registro ${index + 1}: ${path} — ${i.message}`;
  });
}

export function parseImportFile(text: string): ParsedImport {
  if (new TextEncoder().encode(text).length > IMPORT_MAX_BYTES) {
    return {
      ok: false,
      errors: [`Arquivo grande demais (máximo ${IMPORT_MAX_BYTES / 1024} KiB).`],
    };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ["O arquivo não é um JSON válido."] };
  }
  const records = Array.isArray(raw) ? raw : [raw];
  if (records.length === 0) return { ok: false, errors: ["Nenhum registro no arquivo."] };
  if (records.length > IMPORT_MAX_RECORDS) {
    return { ok: false, errors: [`No máximo ${IMPORT_MAX_RECORDS} registros por importação.`] };
  }
  const errors: string[] = [];
  const payloads: SaveAssessmentPayload[] = [];
  records.forEach((record, index) => {
    const parsed = SaveAssessmentPayload.safeParse(record);
    if (parsed.success) payloads.push(parsed.data);
    else errors.push(...describeIssues(index, parsed.error.issues));
  });
  const ids = payloads.map((p) => p.request_id);
  if (new Set(ids).size !== ids.length)
    errors.push("O mesmo request_id aparece em mais de um registro.");
  return errors.length ? { ok: false, errors } : { ok: true, payloads };
}

export type ImportOutcome =
  | { request_id: string; status: "saved" | "already_saved"; assessment_id: string }
  | { request_id: string; status: "not_saved"; code: string; message: string };

/** Texto de cada resultado: só "salvo" com recibo confirmado (saved / already_saved). */
export function outcomeText(o: ImportOutcome): string {
  if (o.status === "not_saved") return `NÃO salvo (${o.code}): ${o.message}`;
  return o.status === "saved"
    ? `Salvo (recibo ${o.request_id}).`
    : `Já estava salvo (recibo ${o.request_id}); nada duplicado.`;
}
