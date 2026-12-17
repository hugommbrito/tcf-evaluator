/**
 * Gráfico de evolução de uma série (tarefa ou EE global; PRD §6.1–§6.2). Pontos pontuais ligados só
 * entre vizinhos com nota (lacuna não vira zero), faixas como segmentos verticais (sem ponto médio) e
 * uma tabela acessível com o mesmo conteúdo: cada linha abre o registro de origem (teclado incluído).
 */
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { type ChartRow, methodologiesOf, trainingAverage } from "./chart-data.ts";
import { dateText } from "./format.ts";
import { Empty } from "./states.tsx";

export type ProgressChartProps = {
  title: string;
  rows: readonly ChartRow[];
  /** Limiar da meta, só na série da EE global (nunca nas tarefas). */
  threshold?: number | null;
  onSelect?: (key: string) => void;
  width?: number;
  height?: number;
};

function rowText(r: ChartRow): string {
  if (r.score !== null) return `${r.score}/20`;
  if (r.range) return `${r.range[0]}–${r.range[1]}/20 (faixa)`;
  return "indeterminada (sem nota)";
}

export function ProgressChart({
  title,
  rows,
  threshold = null,
  onSelect,
  width = 560,
  height = 220,
}: ProgressChartProps) {
  if (rows.length === 0) {
    return <Empty title={`${title}: nenhuma avaliação neste filtro.`} />;
  }
  const data = rows.map((r) => ({ ...r, label: dateText(r.date) }));
  const average = trainingAverage(rows);
  const methods = methodologiesOf(rows);
  const summary = `${title}: ${rows.length} avaliação(ões), ${rows.filter((r) => r.score !== null || r.range).length} com nota ou faixa.`;
  return (
    <figure className="tcf-chart">
      <figcaption>
        <strong>{title}</strong> — {summary}
        {average
          ? ` Média de treino (só notas pontuais, n = ${average.n}): ${average.value}/20.`
          : ""}
        {methods.length > 1
          ? ` Atenção: metodologias diferentes (${methods.join(", ")}); comparação limitada.`
          : ""}
      </figcaption>
      <div className="tcf-chart-canvas" role="img" aria-label={summary}>
        <ComposedChart
          width={width}
          height={height}
          data={data}
          margin={{ top: 8, right: 16, bottom: 8, left: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="label" />
          <YAxis domain={[0, 20]} ticks={[0, 4, 8, 12, 16, 20]} />
          <Tooltip />
          {threshold !== null ? (
            <ReferenceLine y={threshold} stroke="#9a3412" strokeDasharray="4 4" label="meta" />
          ) : null}
          <Bar dataKey="range" barSize={6} fill="#2563eb" isAnimationActive={false} name="faixa" />
          <Line
            dataKey="score"
            connectNulls={false}
            stroke="#1d4ed8"
            strokeWidth={2}
            isAnimationActive={false}
            name="nota"
          />
        </ComposedChart>
      </div>
      <table className="tcf-table">
        <caption className="tcf-sr-only">{title}: dados do gráfico</caption>
        <thead>
          <tr>
            <th scope="col">Data</th>
            <th scope="col">Estimativa</th>
            <th scope="col">Metodologia</th>
            {onSelect ? <th scope="col">Registro</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className={r.indeterminate ? "tcf-gap" : undefined}>
              <td>{dateText(r.date)}</td>
              <td>{rowText(r)}</td>
              <td>{r.methodology_version}</td>
              {onSelect ? (
                <td>
                  <button type="button" onClick={() => onSelect(r.key)}>
                    Abrir<span className="tcf-sr-only"> a avaliação de {dateText(r.date)}</span>
                  </button>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
