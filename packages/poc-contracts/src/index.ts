/**
 * Contratos das duas ferramentas de teste da PoC (ARCHITECTURE.md §3.2).
 *
 * Escopo: somente E0. Não é o schema de produção (BE-02) nem o contrato de avaliação (§6).
 * Regra de segurança: nenhuma entrada aceita `user_id` ou qualquer campo extra — o titular
 * vem sempre do token OAuth validado no servidor (ADR-05). Por isso todos os objetos são estritos.
 */
import { z } from "zod";

export const POC_CONTRACT_VERSION = "0.1.0";

export const TOOL_NAMES = {
  saveTestAssessment: "save_test_assessment",
  getTestAssessments: "get_test_assessments",
} as const;

/** Tâche 1, 2 ou 3. */
export const TaskType = z.int().min(1).max(3);

/** Nota pedagógica de teste, inteira de 0 a 20. */
export const Score = z.int().min(0).max(20);

/** Chave idempotente gerada pelo fluxo do cliente e reutilizada na mesma operação. */
export const RequestId = z.uuid();

export const SaveTestAssessmentInput = z.strictObject({
  request_id: RequestId,
  task: TaskType,
  score: Score,
});
export type SaveTestAssessmentInput = z.infer<typeof SaveTestAssessmentInput>;

/** Só `saved` e `already_saved` confirmam persistência (ARCHITECTURE §5.2). */
export const SaveStatus = z.enum(["saved", "already_saved"]);
export type SaveStatus = z.infer<typeof SaveStatus>;

export const TestAssessment = z.strictObject({
  id: z.uuid(),
  task: TaskType,
  score: Score,
  /** timestamptz do Postgres, com offset e precisão de microssegundos. */
  created_at: z.iso.datetime({ offset: true }),
});
export type TestAssessment = z.infer<typeof TestAssessment>;

export const SaveTestAssessmentOutput = z.strictObject({
  ...TestAssessment.shape,
  status: SaveStatus,
});
export type SaveTestAssessmentOutput = z.infer<typeof SaveTestAssessmentOutput>;

export const GET_TEST_ASSESSMENTS_DEFAULT_LIMIT = 20;
export const GET_TEST_ASSESSMENTS_MAX_LIMIT = 50;

export const GetTestAssessmentsInput = z.strictObject({
  limit: z.int().min(1).max(GET_TEST_ASSESSMENTS_MAX_LIMIT).optional(),
});
export type GetTestAssessmentsInput = z.infer<typeof GetTestAssessmentsInput>;

export const GetTestAssessmentsOutput = z.strictObject({
  items: z.array(TestAssessment).max(GET_TEST_ASSESSMENTS_MAX_LIMIT),
});
export type GetTestAssessmentsOutput = z.infer<typeof GetTestAssessmentsOutput>;

/** Códigos de erro previsíveis (ARCHITECTURE §7). */
export const ERROR_CODES = [
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "CONSENT_REQUIRED",
  "NOT_FOUND",
  "VALIDATION_ERROR",
  "IDEMPOTENCY_CONFLICT",
  "VERSION_CONFLICT",
  "SESSION_EXPIRED",
  "METHOD_UNSUPPORTED",
  "QUOTA_LIMIT",
  "RATE_LIMIT",
  "TEMPORARILY_UNAVAILABLE",
] as const;

export const ErrorCode = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCode>;

export const ToolError = z.strictObject({
  code: ErrorCode,
  message: z.string().min(1),
  retryable: z.boolean(),
});
export type ToolError = z.infer<typeof ToolError>;
