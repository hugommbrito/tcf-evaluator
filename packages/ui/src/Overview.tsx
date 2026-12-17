/** Visão geral (PRD §6.1): meta, data da prova, contagens de treino e última EE global. */
import type { ProgressOutput } from "@tcf/schemas";
import { dateText, ESTIMATE_NOTICE, nclcText, scoreText, TASK_LABEL } from "./format.ts";
import { Empty } from "./states.tsx";

const TARGET_TEXT: Record<ProgressOutput["target"]["status"], string> = {
  no_target:
    "Sem meta NCLC definida. Defina uma meta, se quiser, na conversa ou na página da conta.",
  no_global:
    "Ainda não há prova completa avaliada: a meta não pode ser aferida globalmente. Tarefas isoladas são só indicação de treino.",
  not_defensible:
    "A EE global mais recente é parcial ou indeterminada: não há distância defensável até a meta.",
  uncertain: "A faixa da EE global mais recente contém o limiar da meta: distância incerta.",
  below: "A EE global estimada mais recente está abaixo da meta.",
  reached:
    "A EE global estimada mais recente já atinge a meta (estimativa, não resultado oficial).",
};

export function Overview({ progress }: { progress: ProgressOutput }) {
  const { target, task_series, global_series } = progress;
  const total = task_series.reduce((n, s) => n + s.count, 0) + global_series.count;
  const lastGlobal = target.latest_global;
  return (
    <section className="tcf-panel" aria-labelledby="tcf-overview-title">
      <h2 id="tcf-overview-title">Visão geral</h2>
      <div className="tcf-cards">
        <div className="tcf-card">
          <p className="tcf-card-label">Meta NCLC (Expression écrite)</p>
          <p className="tcf-card-value">
            {target.target_nclc === null
              ? "não definida"
              : `NCLC ${target.target_nclc} (a partir de ${target.threshold_score}/20)`}
          </p>
          <p>
            {TARGET_TEXT[target.status]}
            {target.status === "below" && target.distance
              ? ` Faltam ${target.distance.min === target.distance.max ? target.distance.min : `${target.distance.min}–${target.distance.max}`} ponto(s).`
              : ""}
          </p>
        </div>
        <div className="tcf-card">
          <p className="tcf-card-label">Data da prova</p>
          <p className="tcf-card-value">
            {target.exam_date ? dateText(`${target.exam_date}T00:00:00Z`) : "não informada"}
          </p>
          {target.days_until_exam !== null ? (
            <p>
              {target.days_until_exam >= 0
                ? `Faltam ${target.days_until_exam} dia(s).`
                : `A data passou há ${-target.days_until_exam} dia(s).`}
            </p>
          ) : null}
        </div>
        <div className="tcf-card">
          <p className="tcf-card-label">Última EE global (prova completa)</p>
          {lastGlobal ? (
            <>
              <p className="tcf-card-value">{scoreText(lastGlobal)}</p>
              <p>
                {nclcText(lastGlobal, "global") ?? "sem NCLC"} · {dateText(lastGlobal.created_at)} ·
                metodologia {lastGlobal.methodology_version}
              </p>
            </>
          ) : (
            <p className="tcf-card-value">nenhuma ainda</p>
          )}
        </div>
      </div>
      {total === 0 ? (
        <Empty title="Nenhuma avaliação salva ainda.">
          Peça ao Corrector para avaliar um texto com o armazenamento ligado; ele aparece aqui.
        </Empty>
      ) : (
        <table className="tcf-table">
          <caption>
            Avaliações de treino por tarefa (
            {progress.versions === "first"
              ? "primeira de cada produção"
              : progress.versions === "latest"
                ? "última versão"
                : "todas as versões"}
            )
          </caption>
          <thead>
            <tr>
              <th scope="col">Série</th>
              <th scope="col">Avaliações</th>
              <th scope="col">Com nota ou faixa</th>
            </tr>
          </thead>
          <tbody>
            {task_series.map((s) => (
              <tr key={s.task_type}>
                <th scope="row">{TASK_LABEL[s.task_type]}</th>
                <td>{s.count}</td>
                <td>{s.scored_count}</td>
              </tr>
            ))}
            <tr>
              <th scope="row">EE global</th>
              <td>{global_series.count}</td>
              <td>{global_series.scored_count}</td>
            </tr>
          </tbody>
        </table>
      )}
      <p className="tcf-notice">{ESTIMATE_NOTICE}</p>
    </section>
  );
}
