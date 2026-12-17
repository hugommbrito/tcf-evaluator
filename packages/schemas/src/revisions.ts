/**
 * Comparação de revisões (`compare_revisions`, TRK-03; FR-09). Versões são imutáveis: comparar nunca
 * altera nada. O banco devolve a cadeia e os dois retratos; o servidor MCP acrescenta o diff de palavras.
 */
import { z } from "zod";
import {
  CefrLevel,
  ErrorCategory,
  Nclc,
  NclcRange,
  Score20,
  ScoreRange,
  SemVer,
  TaskType,
} from "./domain.ts";

export const CompareRevisionsInput = z
  .strictObject({
    production_id: z.uuid(),
    /** As duas ou nenhuma (padrão: primeira × última versão). */
    version_a: z.uuid().optional(),
    version_b: z.uuid().optional(),
  })
  .refine((i) => (i.version_a === undefined) === (i.version_b === undefined), {
    message: "informe version_a e version_b, ou nenhuma",
    path: ["version_b"],
  })
  .refine((i) => i.version_a === undefined || i.version_a !== i.version_b, {
    message: "escolha duas versões diferentes",
    path: ["version_b"],
  });
export type CompareRevisionsInput = z.infer<typeof CompareRevisionsInput>;

export const VersionSnapshot = z.strictObject({
  version_id: z.uuid(),
  version_no: z.int().min(1),
  parent_version_id: z.uuid().nullable(),
  created_at: z.iso.datetime({ offset: true }),
  original_text: z.string(),
  assessment: z
    .strictObject({
      assessment_id: z.uuid(),
      created_at: z.iso.datetime({ offset: true }),
      status: z.enum(["complete", "partial"]),
      score: Score20.nullable(),
      score_range: ScoreRange.nullable(),
      cefr: CefrLevel.nullable(),
      nclc: Nclc.nullable(),
      nclc_range: NclcRange.nullable(),
      methodology_version: SemVer,
      word_count: z.int().min(0).nullable(),
      errors_by_category: z.partialRecord(ErrorCategory, z.int().min(0)),
      error_count: z.int().min(0),
      style_count: z.int().min(0),
    })
    .nullable(),
});
export type VersionSnapshot = z.infer<typeof VersionSnapshot>;

export const DiffPartSchema = z.strictObject({
  op: z.enum(["equal", "insert", "delete"]),
  text: z.string(),
});

export const RevisionsComparison = z.strictObject({
  production_id: z.uuid(),
  task_type: TaskType,
  versions: z.array(
    z.strictObject({
      version_id: z.uuid(),
      version_no: z.int().min(1),
      parent_version_id: z.uuid().nullable(),
      created_at: z.iso.datetime({ offset: true }),
      assessments: z.int().min(0),
    }),
  ),
  comparison: z
    .strictObject({
      a: VersionSnapshot,
      b: VersionSnapshot,
      methodology_differs: z.boolean(),
      /** Acrescentado pelo servidor MCP; null quando o texto é longo demais para o diff. */
      diff: z.array(DiffPartSchema).nullable().optional(),
    })
    .nullable(),
});
export type RevisionsComparison = z.infer<typeof RevisionsComparison>;
