/**
 * Consultas do histórico (FR-08, BE-07): listagem paginada por cursor estável `(created_at, id)`,
 * sem textos por padrão, e detalhe de uma avaliação. Nunca aceitam titular: a RLS restringe ao token.
 */
import { z } from "zod";
import { AssessmentBody, AssessmentInput } from "./assessment.ts";
import {
  AssessmentMode,
  CefrLevel,
  LIMITS,
  Nclc,
  NclcRange,
  Score20,
  ScoreRange,
  SemVer,
  TaskType,
} from "./domain.ts";

export const SourceKind = z.enum(["mcp", "manual_import"]);

/** Cursor opaco gerado pelo servidor. */
export const Cursor = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_-]+$/);

export const ListAssessmentsInput = z.strictObject({
  task_type: TaskType.optional(),
  mode: AssessmentMode.optional(),
  methodology_version: SemVer.optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  cursor: Cursor.optional(),
  limit: z.int().min(1).max(LIMITS.pageSize).optional(),
});
export type ListAssessmentsInput = z.infer<typeof ListAssessmentsInput>;

export const AssessmentSummary = z.strictObject({
  assessment_id: z.uuid(),
  production_id: z.uuid(),
  version_id: z.uuid(),
  version_no: z.int().min(1),
  task_type: TaskType,
  mode: AssessmentMode,
  status: z.enum(["complete", "partial"]),
  score: Score20.nullable(),
  score_range: ScoreRange.nullable(),
  cefr: CefrLevel.nullable(),
  nclc: Nclc.nullable(),
  nclc_range: NclcRange.nullable(),
  methodology_version: SemVer,
  source_kind: SourceKind,
  created_at: z.iso.datetime({ offset: true }),
});
export type AssessmentSummary = z.infer<typeof AssessmentSummary>;

export const ListAssessmentsOutput = z.strictObject({
  items: z.array(AssessmentSummary).max(LIMITS.pageSize),
  next_cursor: Cursor.nullable(),
});

export type ListAssessmentsOutput = z.infer<typeof ListAssessmentsOutput>;

export const GetAssessmentInput = z.strictObject({ assessment_id: z.uuid() });

export const AssessmentDetail = z.strictObject({
  summary: AssessmentSummary,
  parent_version_id: z.uuid().nullable(),
  input: AssessmentInput,
  assessment: AssessmentBody,
});
export type AssessmentDetail = z.infer<typeof AssessmentDetail>;
