/** Comparação de versões (PRD §6.1 "Revisões"; FR-09): notas, erros, palavras e diff do texto. */
import type { RevisionsComparison, VersionSnapshot } from "@tcf/schemas";

/** Chave estável de cada trecho do diff: operação + posição acumulada no texto combinado. */
function keyed<T extends { op: string; text: string }>(
  parts: readonly T[],
): Array<T & { key: string }> {
  let offset = 0;
  return parts.map((p) => {
    const key = `${p.op}-${offset}`;
    offset += p.text.length;
    return { ...p, key };
  });
}

import { CEFR_LABEL, dateText, nclcText, scoreText, TASK_LABEL } from "./format.ts";
import { Empty } from "./states.tsx";

function Snapshot({ v, label }: { v: VersionSnapshot; label: string }) {
  const a = v.assessment;
  return (
    <div className="tcf-card">
      <p className="tcf-card-label">
        {label}: versão {v.version_no} · {dateText(v.created_at)}
      </p>
      {a ? (
        <>
          <p className="tcf-card-value">
            {scoreText(a)}
            {a.cefr ? ` · ${CEFR_LABEL[a.cefr]}` : ""}
          </p>
          <p>
            {nclcText(a) ?? "sem NCLC"} · erros efetivos: {a.error_count} · estilo: {a.style_count}{" "}
            · palavras: {a.word_count ?? "—"} · metodologia {a.methodology_version}
          </p>
        </>
      ) : (
        <p>Versão sem avaliação salva.</p>
      )}
    </div>
  );
}

export function RevisionCompareView({ data }: { data: RevisionsComparison }) {
  if (!data.comparison) {
    return (
      <Empty
        title={`${TASK_LABEL[data.task_type]}: só ${data.versions.length} versão — nada a comparar ainda.`}
      >
        Ao salvar uma revisão do mesmo texto, as versões aparecem aqui lado a lado.
      </Empty>
    );
  }
  const { a, b, diff, methodology_differs } = data.comparison;
  return (
    <section className="tcf-panel" aria-labelledby="tcf-compare-title">
      <h2 id="tcf-compare-title">
        Revisões — {TASK_LABEL[data.task_type]} ({data.versions.length} versões)
      </h2>
      {methodology_differs ? (
        <p className="tcf-warning" role="note">
          As duas avaliações usam metodologias diferentes: a comparação das notas é limitada.
        </p>
      ) : null}
      <div className="tcf-cards">
        <Snapshot v={a} label="Antes" />
        <Snapshot v={b} label="Depois" />
      </div>
      <h3>Diferenças no texto</h3>
      {diff ? (
        <p className="tcf-diff" lang="fr">
          {keyed(diff).map((part) =>
            part.op === "equal" ? (
              <span key={part.key}>{part.text}</span>
            ) : part.op === "insert" ? (
              <ins key={part.key}>
                <span className="tcf-sr-only">[acrescentado] </span>
                {part.text}
              </ins>
            ) : (
              <del key={part.key}>
                <span className="tcf-sr-only">[removido] </span>
                {part.text}
              </del>
            ),
          )}
        </p>
      ) : (
        <p>Texto longo demais para mostrar as diferenças palavra a palavra.</p>
      )}
    </section>
  );
}
