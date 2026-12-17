/**
 * Linhas dos gráficos de evolução (PRD §6.2): uma série por vez (tarefa ou EE global), em ordem
 * cronológica. Ponto pontual vira `score`; faixa vira `range` [min, max] (desenhada como segmento,
 * nunca como ponto médio); indeterminada não tem valor (lacuna, não zero).
 */
type PointLike = {
  created_at: string;
  score: number | null;
  score_range: { min: number; max: number } | null;
  indeterminate: boolean;
  methodology_version: string;
};

export type ChartRow = {
  key: string;
  index: number;
  date: string;
  score: number | null;
  range: [number, number] | null;
  indeterminate: boolean;
  methodology_version: string;
};

export function toChartRows<T extends PointLike>(
  points: readonly T[],
  idOf: (p: T) => string,
): ChartRow[] {
  return points.map((p, index) => ({
    key: idOf(p),
    index,
    date: p.created_at,
    score: p.score,
    range: p.score === null && p.score_range ? [p.score_range.min, p.score_range.max] : null,
    indeterminate: p.indeterminate,
    methodology_version: p.methodology_version,
  }));
}

/** Média pedagógica opcional: só pontos com nota pontual; nunca usa faixas nem lacunas. */
export function trainingAverage(rows: readonly ChartRow[]): { value: number; n: number } | null {
  const scored = rows.filter((r) => r.score !== null).map((r) => r.score as number);
  if (scored.length === 0) return null;
  return {
    value: Math.round((scored.reduce((a, b) => a + b, 0) / scored.length) * 10) / 10,
    n: scored.length,
  };
}

export function methodologiesOf(rows: readonly ChartRow[]): string[] {
  return [...new Set(rows.map((r) => r.methodology_version))];
}
