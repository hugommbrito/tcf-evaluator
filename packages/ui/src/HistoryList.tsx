/** Histórico paginado (PRD §6.1): sem textos, com estimativa, status, metodologia, origem e data. */
import type { AssessmentSummary } from "@tcf/schemas";
import {
  CEFR_LABEL,
  dateText,
  nclcText,
  SOURCE_LABEL,
  STATUS_LABEL,
  scoreText,
  TASK_LABEL,
} from "./format.ts";
import { Empty } from "./states.tsx";

export type HistoryListProps = {
  items: readonly AssessmentSummary[];
  hasMore: boolean;
  loadingMore?: boolean;
  onOpen?: (assessmentId: string) => void;
  onCompare?: (productionId: string) => void;
  onMore?: () => void;
};

export function HistoryList({
  items,
  hasMore,
  loadingMore = false,
  onOpen,
  onCompare,
  onMore,
}: HistoryListProps) {
  if (items.length === 0) {
    return (
      <Empty title="Nenhuma avaliação neste filtro.">
        Avaliações salvas pelo Corrector ou importadas no portal aparecem aqui.
      </Empty>
    );
  }
  return (
    <div>
      <table className="tcf-table">
        <caption>Histórico de avaliações (mais recentes primeiro)</caption>
        <thead>
          <tr>
            <th scope="col">Data</th>
            <th scope="col">Tarefa</th>
            <th scope="col">Versão</th>
            <th scope="col">Estimativa</th>
            <th scope="col">Status</th>
            <th scope="col">Origem</th>
            <th scope="col">Ações</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.assessment_id}>
              <td>{dateText(i.created_at)}</td>
              <td>{TASK_LABEL[i.task_type]}</td>
              <td>{i.version_no}</td>
              <td>
                {scoreText(i)}
                {i.cefr ? ` · ${CEFR_LABEL[i.cefr]}` : ""}
                {nclcText(i) ? ` · ${nclcText(i)}` : ""}
                <span className="tcf-muted"> · metodologia {i.methodology_version}</span>
              </td>
              <td>{STATUS_LABEL[i.status]}</td>
              <td>{SOURCE_LABEL[i.source_kind]}</td>
              <td className="tcf-actions">
                {onOpen ? (
                  <button type="button" onClick={() => onOpen(i.assessment_id)}>
                    Abrir
                    <span className="tcf-sr-only"> a avaliação de {dateText(i.created_at)}</span>
                  </button>
                ) : null}
                {onCompare && i.version_no > 1 ? (
                  <button type="button" onClick={() => onCompare(i.production_id)}>
                    Comparar versões
                  </button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {hasMore && onMore ? (
        <button type="button" onClick={onMore} disabled={loadingMore}>
          {loadingMore ? "Carregando…" : "Carregar mais"}
        </button>
      ) : null}
    </div>
  );
}
