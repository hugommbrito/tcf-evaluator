/**
 * Recibos de operação (ARCHITECTURE §5.1 `operation_receipts`, §7.1). A chave idempotente é
 * (titular, operação, request_id); mesmo payload devolve o mesmo recibo (`already_saved`), payload
 * diferente é `IDEMPOTENCY_CONFLICT`. Só `saved`/`already_saved` confirmam persistência.
 */
import { z } from "zod";
import { ConfirmedSaveStatus, RequestId } from "./core.ts";

export const OPERATIONS = ["save_assessment", "save_exam_assessment"] as const;
export const OperationName = z.enum(OPERATIONS);
export type OperationName = z.infer<typeof OperationName>;

export const SaveAssessmentResult = z.strictObject({
  production_id: z.uuid(),
  version_id: z.uuid(),
  version_no: z.int().min(1),
  assessment_id: z.uuid(),
});

export const SaveExamAssessmentResult = z.strictObject({
  session_id: z.uuid(),
  exam_assessment_id: z.uuid(),
});

const receiptBase = {
  request_id: RequestId,
  status: ConfirmedSaveStatus,
  created_at: z.iso.datetime({ offset: true }),
};

export const Receipt = z.discriminatedUnion("operation", [
  z.strictObject({
    operation: z.literal("save_assessment"),
    ...receiptBase,
    result: SaveAssessmentResult,
  }),
  z.strictObject({
    operation: z.literal("save_exam_assessment"),
    ...receiptBase,
    result: SaveExamAssessmentResult,
  }),
]);
export type Receipt = z.infer<typeof Receipt>;

export const GetOperationReceiptInput = z.strictObject({
  operation: OperationName,
  request_id: RequestId,
});
