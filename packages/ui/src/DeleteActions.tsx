/**
 * Exclusão com confirmação explícita (FR-16; TRK-08): duas etapas (pedir → confirmar), com o impacto
 * escrito antes da confirmação e o resultado anunciado. Só aparece quando a interface recebe as ações
 * (o portal liga; o widget não).
 */
import { useState } from "react";
import type { Result } from "./data-source.ts";

export type DeleteHandlers = {
  onDeleteAssessment?: (assessmentId: string) => Promise<Result<unknown>>;
  onDeleteProduction?: (productionId: string) => Promise<Result<unknown>>;
};

type Target = { kind: "assessment" | "production"; id: string } | null;

const IMPACT = {
  assessment:
    "Exclui definitivamente esta avaliação e os erros dela. O texto da versão continua. Se ela fazia parte de um resultado de prova completa, esse resultado também é excluído.",
  production:
    "Exclui definitivamente esta produção: todas as versões do texto, as avaliações delas e os resultados de prova completa que dependiam delas.",
};

export function DeleteActions({
  assessmentId,
  productionId,
  handlers,
  onDeleted,
}: {
  assessmentId: string;
  productionId: string;
  handlers: DeleteHandlers;
  onDeleted: () => void;
}) {
  const [target, setTarget] = useState<Target>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (!handlers.onDeleteAssessment && !handlers.onDeleteProduction) return null;

  async function confirm(): Promise<void> {
    if (!target) return;
    setBusy(true);
    const run =
      target.kind === "assessment" ? handlers.onDeleteAssessment : handlers.onDeleteProduction;
    const r = run ? await run(target.id) : null;
    setBusy(false);
    if (r?.ok) {
      setMessage("Excluído definitivamente.");
      onDeleted();
    } else {
      setMessage(`Não foi excluído: ${r && !r.ok ? r.error.message : "ação indisponível"}`);
    }
  }

  return (
    <section className="tcf-danger" aria-labelledby="tcf-delete-title">
      <h3 id="tcf-delete-title">Excluir</h3>
      <p className="tcf-muted">
        Antes de excluir, você pode exportar seus dados na página da conta.
      </p>
      {target === null ? (
        <div className="tcf-actions">
          {handlers.onDeleteAssessment ? (
            <button
              type="button"
              onClick={() => setTarget({ kind: "assessment", id: assessmentId })}
            >
              Excluir esta avaliação…
            </button>
          ) : null}
          {handlers.onDeleteProduction ? (
            <button
              type="button"
              onClick={() => setTarget({ kind: "production", id: productionId })}
            >
              Excluir a produção inteira…
            </button>
          ) : null}
        </div>
      ) : (
        <div
          role="alertdialog"
          aria-labelledby="tcf-delete-confirm"
          aria-describedby="tcf-delete-impact"
        >
          <p id="tcf-delete-confirm">
            <strong>Confirmar exclusão definitiva?</strong>
          </p>
          <p id="tcf-delete-impact">{IMPACT[target.kind]}</p>
          <div className="tcf-actions">
            <button
              type="button"
              className="tcf-danger-button"
              onClick={() => void confirm()}
              disabled={busy}
            >
              {busy ? "Excluindo…" : "Sim, excluir definitivamente"}
            </button>
            <button type="button" onClick={() => setTarget(null)} disabled={busy}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {message ? <p role="status">{message}</p> : null}
    </section>
  );
}
