/**
 * Erros recorrentes (PRD §6.1–§6.2; FR-12): erros efetivos por categoria, estilo à parte, taxa por 100
 * palavras sempre com denominador e amostra, exemplos próprios. Descrição, não penalização.
 */
import type { ErrorPatternsOutput } from "@tcf/schemas";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { CATEGORY_LABEL, dateText } from "./format.ts";
import { Empty } from "./states.tsx";

const rate = (r: number | null) => (r === null ? "—" : r.toLocaleString("pt-BR"));

export function ErrorPatternsView({
  data,
  width = 560,
  height = 240,
}: {
  data: ErrorPatternsOutput;
  width?: number;
  height?: number;
}) {
  if (data.assessments === 0) {
    return <Empty title="Ainda não há avaliações para analisar erros." />;
  }
  const rows = data.categories.map((c) => ({
    ...c,
    label: CATEGORY_LABEL[c.category_code] ?? c.category_code,
  }));
  const summary = `Amostra: ${data.assessments} avaliação(ões) e ${data.words} palavras nos originais. Erros efetivos: ${data.totals.errors} (${data.totals.per_100_words === null ? "sem taxa: sem contagem de palavras" : `${rate(data.totals.per_100_words)} por 100 palavras`}). Sugestões de estilo, que não contam como erro: ${data.totals.style}.`;
  return (
    <section className="tcf-panel" aria-labelledby="tcf-errors-title">
      <h2 id="tcf-errors-title">Erros recorrentes</h2>
      <p>{summary}</p>
      <div
        className="tcf-chart-canvas"
        role="img"
        aria-label={`Erros efetivos por categoria. ${summary}`}
      >
        <BarChart
          width={width}
          height={height}
          data={rows}
          layout="vertical"
          margin={{ left: 140, right: 16 }}
        >
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis type="number" allowDecimals={false} />
          <YAxis type="category" dataKey="label" width={140} />
          <Tooltip />
          <Bar dataKey="errors" name="erros efetivos" fill="#1d4ed8" isAnimationActive={false} />
          <Bar
            dataKey="style"
            name="estilo (não é erro)"
            fill="#94a3b8"
            isAnimationActive={false}
          />
        </BarChart>
      </div>
      <table className="tcf-table">
        <caption>
          Por categoria (taxa por 100 palavras dos originais; denominador: {data.words})
        </caption>
        <thead>
          <tr>
            <th scope="col">Categoria</th>
            <th scope="col">Erros efetivos</th>
            <th scope="col">Por 100 palavras</th>
            <th scope="col">Estilo</th>
            <th scope="col">Como etiqueta secundária</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.category_code}>
              <th scope="row">{c.label}</th>
              <td>{c.errors}</td>
              <td>{rate(c.per_100_words)}</td>
              <td>{c.style}</td>
              <td>{c.as_secondary}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.some((c) => c.examples.length > 0) ? (
        <div>
          <h3>Exemplos dos seus textos</h3>
          <ul className="tcf-examples">
            {rows.flatMap((c) =>
              c.examples.map((e) => (
                <li key={`${c.category_code}-${e.assessment_id}-${e.original}`}>
                  <span className="tcf-muted">
                    {c.label} · {dateText(e.assessed_at)}:
                  </span>{" "}
                  <del>{e.original}</del>
                  {e.correction ? (
                    <>
                      {" → "}
                      <ins>{e.correction}</ins>
                    </>
                  ) : null}{" "}
                  — {e.explanation}
                </li>
              )),
            )}
          </ul>
        </div>
      ) : null}
      <p className="tcf-notice">Taxa descritiva de treino: não é penalização nem nota.</p>
    </section>
  );
}
