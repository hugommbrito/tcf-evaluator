/**
 * Exclusão e exportação (FR-16, NFR-05; BE-08). Exclusão definitiva exige confirmação explícita
 * (`confirm: true`); a exclusão da conta só existe no portal (sessão própria, ADR-19).
 */
import { z } from "zod";

export const DeleteAssessmentInput = z.strictObject({
  assessment_id: z.uuid(),
  /** O usuário confirmou explicitamente, nesta conversa, a exclusão definitiva. */
  confirm: z.literal(true),
});

export const DeleteProductionInput = z.strictObject({
  production_id: z.uuid(),
  confirm: z.literal(true),
});

export const DeletionResult = z.strictObject({
  kind: z.enum(["assessment", "production"]),
  id: z.uuid(),
  assessments_removed: z.int().min(0),
  /** Resultados globais que dependiam do que foi excluído e saíram junto. */
  exam_assessments_removed: z.array(z.uuid()),
});
export type DeletionResult = z.infer<typeof DeletionResult>;

/** Texto exato que o titular digita para excluir a conta. */
export const ACCOUNT_DELETION_CONFIRMATION = "EXCLUIR MINHA CONTA";

/** Cabeçalho do arquivo de exportação (o conteúdo segue AssessmentDetail e afins). */
export const ExportHeader = z.object({
  format: z.literal("tcf-canada-writing-coach-export"),
  version: z.string(),
  exported_at: z.iso.datetime({ offset: true }),
  assessments: z.array(z.unknown()),
  exam_assessments: z.array(z.unknown()),
  consent_history: z.array(z.unknown()),
});
