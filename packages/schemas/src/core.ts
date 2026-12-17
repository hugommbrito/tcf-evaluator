/**
 * Primitivas transversais dos contratos (re-exportadas por index.ts).
 *
 * BE-01: só as peças transversais, já provadas na PoC (ARCHITECTURE §5.2 e §7). Os schemas de
 * domínio (produção, versão, avaliação, global, erros, consentimentos, recibos) entram no BE-02.
 *
 * Regras:
 *   - Nenhuma entrada aceita `user_id`, origem do registro ou qualquer campo extra: o titular vem do
 *     token validado no servidor (ADR-05) e a origem é derivada dele pelo banco (ADR-16). Por isso
 *     todo objeto é estrito.
 *   - Imports relativos com extensão `.ts` e só dependências que rodam em Node e Deno.
 */
import { z } from "zod";

/** Versão dos contratos (NFR-09). Fica abaixo de 1.0.0 enquanto o E1 define os contratos. */
export const SCHEMA_VERSION = "0.1.0";

/** Chave idempotente gerada pelo fluxo do cliente e reutilizada na mesma operação (§7.1). */
export const RequestId = z.uuid();
export type RequestId = z.infer<typeof RequestId>;

/** Códigos de erro previsíveis das ferramentas e funções (ARCHITECTURE §7). */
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

/** Erro previsível: código estável, mensagem de ação e se vale tentar de novo. */
export const ToolError = z.strictObject({
  code: ErrorCode,
  message: z.string().min(1).max(500),
  retryable: z.boolean(),
  /** Identificador da requisição nos logs (BE-10), para suporte; não identifica o titular. */
  correlation_id: z.uuid().optional(),
});
export type ToolError = z.infer<typeof ToolError>;

/**
 * Estado de uma operação de gravação (ARCHITECTURE §5.2). `unknown` = timeout ou resposta perdida:
 * consultar o recibo antes de tentar de novo.
 */
export const OperationStatus = z.enum(["pending", "saved", "already_saved", "rejected", "unknown"]);
export type OperationStatus = z.infer<typeof OperationStatus>;

/** Só estes dois estados confirmam persistência. Nunca afirmar "salvo" fora deles. */
export const ConfirmedSaveStatus = z.enum(["saved", "already_saved"]);
export type ConfirmedSaveStatus = z.infer<typeof ConfirmedSaveStatus>;

export function isConfirmedSave(status: OperationStatus): status is ConfirmedSaveStatus {
  return ConfirmedSaveStatus.safeParse(status).success;
}
