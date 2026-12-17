/** Estados de carregamento, vazio e erro (NFR-07): sempre com texto, anunciados a leitores de tela. */
import type { ReactNode } from "react";
import type { UiError } from "./data-source.ts";

export function Loading({ label = "Carregando…" }: { label?: string }) {
  return (
    <p className="tcf-state tcf-loading" role="status" aria-live="polite">
      {label}
    </p>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="tcf-state tcf-empty" role="status">
      <p className="tcf-state-title">{title}</p>
      {children ? <p>{children}</p> : null}
    </div>
  );
}

const ACTION: Record<string, string> = {
  UNAUTHENTICATED: "Conecte a conta de novo.",
  RATE_LIMIT: "Tente de novo em instantes.",
  TEMPORARILY_UNAVAILABLE: "Tente de novo em instantes. Seus dados continuam guardados.",
  NOT_FOUND: "O registro não existe nesta conta ou foi excluído.",
};

export function ErrorBox({ error, onRetry }: { error: UiError; onRetry?: () => void }) {
  return (
    <div className="tcf-state tcf-error" role="alert">
      <p className="tcf-state-title">Não foi possível carregar.</p>
      <p>
        {error.message} {ACTION[error.code] ?? ""}
      </p>
      {onRetry ? (
        <button type="button" onClick={onRetry}>
          Tentar de novo
        </button>
      ) : null}
    </div>
  );
}
