/**
 * Erros do banco → erro previsível das ferramentas (ARCHITECTURE §7; S-07 do e1-report).
 *
 * As funções do schema api levantam SQLSTATE PTxxx com `message` = código estável da §7 e
 * `detail` = texto para o usuário. O mapeamento usa esse código (validado contra a lista fechada),
 * nunca texto livre; qualquer outro erro vira TEMPORARILY_UNAVAILABLE com mensagem genérica, sem
 * repassar detalhes internos.
 */
import { ErrorCode, type ToolError } from "./core.ts";

export type DbError = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
};

const RETRYABLE: ReadonlySet<ErrorCode> = new Set(["TEMPORARILY_UNAVAILABLE", "RATE_LIMIT"]);

const DEFAULT_MESSAGES: Record<ErrorCode, string> = {
  UNAUTHENTICATED: "Sessão ausente ou expirada: conecte a conta de novo.",
  FORBIDDEN: "Operação não permitida para esta conexão.",
  CONSENT_REQUIRED: "O armazenamento não está autorizado nesta conta.",
  NOT_FOUND: "Registro não encontrado nesta conta.",
  VALIDATION_ERROR: "Dados inválidos.",
  IDEMPOTENCY_CONFLICT:
    "Este request_id já foi usado com outro conteúdo. Para uma operação nova, gere outro request_id.",
  VERSION_CONFLICT: "O registro mudou ou está num estado que não permite a operação.",
  SESSION_EXPIRED: "O prazo da sessão terminou.",
  METHOD_UNSUPPORTED: "Versão de contrato ou de metodologia não suportada.",
  QUOTA_LIMIT: "O serviço atingiu o limite de capacidade; novas gravações estão pausadas.",
  RATE_LIMIT: "Muitas requisições em pouco tempo. Tente de novo em instantes.",
  TEMPORARILY_UNAVAILABLE: "Serviço indisponível no momento. Tente de novo.",
};

/** Mensagem do usuário limitada ao tamanho do contrato (ToolError.message ≤ 500). */
function clip(text: string): string {
  return text.length <= 500 ? text : `${text.slice(0, 497)}...`;
}

export function toolError(code: ErrorCode, message?: string | null): ToolError {
  return {
    code,
    message: clip(message?.trim() || DEFAULT_MESSAGES[code]),
    retryable: RETRYABLE.has(code),
  };
}

export function toolErrorFromDb(error: DbError): ToolError {
  const known = ErrorCode.safeParse(error.message);
  if (known.success) return toolError(known.data, error.details);
  // Privilégio ou RLS negados sem código nosso: não revela o motivo interno.
  if (error.code === "42501") return toolError("FORBIDDEN");
  // Token rejeitado pela Data API (JWT inválido ou expirado).
  if (error.code === "PGRST301" || error.code === "PGRST303") return toolError("UNAUTHENTICATED");
  return toolError("TEMPORARILY_UNAVAILABLE");
}
