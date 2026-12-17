/**
 * Detalhe de uma avaliação nas sete seções (PRD §5.3), com a ordem e os títulos de packages/assessment.
 * Seção 1: o original exato com destaque só nos erros efetivos. Conteúdo vindo do modelo ou do usuário
 * é sempre texto (nunca HTML): sem injeção de marcação (SEC-06).
 */
import { originalSegments, SECTIONS } from "@tcf/assessment";
import type { AssessmentDetail } from "@tcf/schemas";
import {
  CEFR_LABEL,
  dateText,
  ESTIMATE_NOTICE,
  nclcText,
  SOURCE_LABEL,
  STATUS_LABEL,
  scoreText,
  TASK_LABEL,
} from "./format.ts";

export function AssessmentView({ detail }: { detail: AssessmentDetail }) {
  const { summary, input, assessment } = detail;
  const sections = new Map(assessment.sections.map((s) => [s.id, s.content_md]));
  return (
    <article className="tcf-panel" aria-labelledby="tcf-assessment-title">
      <h2 id="tcf-assessment-title">
        {TASK_LABEL[summary.task_type]} · versão {summary.version_no} ·{" "}
        {dateText(summary.created_at)}
      </h2>
      <p>
        {scoreText(summary)}
        {summary.cefr ? ` · ${CEFR_LABEL[summary.cefr]}` : ""}
        {nclcText(summary) ? ` · ${nclcText(summary)}` : ""} · avaliação{" "}
        {STATUS_LABEL[summary.status]} · metodologia {summary.methodology_version} ·{" "}
        {SOURCE_LABEL[summary.source_kind]}
      </p>
      {assessment.estimate.limitations.length > 0 ? (
        <ul className="tcf-limitations" aria-label="Limitações da estimativa">
          {assessment.estimate.limitations.map((l) => (
            <li key={`lim-${l}`}>{l}</li>
          ))}
        </ul>
      ) : null}
      {input.prompt_text ? (
        <details>
          <summary>Enunciado</summary>
          <p className="tcf-text">{input.prompt_text}</p>
        </details>
      ) : null}
      {SECTIONS.map((s) => {
        if (s.id === "original") {
          return (
            <section key={s.id}>
              <h3>{s.title}</h3>
              <p className="tcf-text" lang="fr">
                {originalSegments(input.original_text, assessment.errors).map((seg) =>
                  seg.mark === null ? (
                    <span key={seg.start}>{seg.text}</span>
                  ) : (
                    <mark key={seg.start} title={assessment.errors[seg.mark]?.explanation}>
                      {seg.text}
                    </mark>
                  ),
                )}
              </p>
              <p className="tcf-muted">{assessment.word_counts.original} palavras.</p>
            </section>
          );
        }
        const content = sections.get(s.id);
        if (content == null) return null;
        return (
          <section key={s.id}>
            <h3>{s.title}</h3>
            <p className="tcf-text">{content}</p>
          </section>
        );
      })}
      <p className="tcf-notice">{ESTIMATE_NOTICE}</p>
    </article>
  );
}
