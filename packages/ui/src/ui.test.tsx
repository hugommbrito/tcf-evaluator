/**
 * TRK-06 — componentes renderizados no servidor (react-dom/server): estados de carregamento, vazio e
 * erro; séries separadas, lacuna sem zero, faixa sem ponto médio; sete seções na ordem com destaque só
 * dos erros efetivos; texto do usuário nunca vira HTML; abas acessíveis.
 */
import type {
  AssessmentDetail,
  ErrorPatternsOutput,
  ProgressOutput,
  RevisionsComparison,
} from "@tcf/schemas";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AssessmentView } from "./AssessmentView.tsx";
import { toChartRows, trainingAverage } from "./chart-data.ts";
import { Dashboard } from "./Dashboard.tsx";
import { DeleteActions } from "./DeleteActions.tsx";
import type { DataSource } from "./data-source.ts";
import { ErrorPatternsView } from "./ErrorPatternsView.tsx";
import { scoreText } from "./format.ts";
import { HistoryList } from "./HistoryList.tsx";
import { Overview } from "./Overview.tsx";
import { ProgressChart } from "./ProgressChart.tsx";
import { RevisionCompareView } from "./RevisionCompareView.tsx";
import { Empty, ErrorBox, Loading } from "./states.tsx";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const point = (
  n: number,
  score: number | null,
  range: { min: number; max: number } | null = null,
) => ({
  assessment_id: id(n),
  production_id: id(100 + n),
  version_no: 1,
  mode: "individual" as const,
  status: "complete" as const,
  created_at: `2026-12-0${n}T10:00:00Z`,
  score,
  score_range: range,
  cefr: null,
  nclc: null,
  nclc_range: null,
  indeterminate: score === null && range === null,
  methodology_version: "1.0.0-rc.1",
  source_kind: "mcp" as const,
});

const progress: ProgressOutput = {
  versions: "first",
  task_series: [
    {
      task_type: 1,
      points: [point(1, 10), point(2, null), point(3, null, { min: 11, max: 13 })],
      count: 3,
      scored_count: 2,
      truncated: false,
    },
    { task_type: 2, points: [], count: 0, scored_count: 0, truncated: false },
    { task_type: 3, points: [], count: 0, scored_count: 0, truncated: false },
  ],
  global_series: { points: [], count: 0, scored_count: 0, truncated: false },
  methodology_versions: ["1.0.0-rc.1"],
  target: {
    target_nclc: 8,
    threshold_score: 12,
    exam_date: null,
    days_until_exam: null,
    status: "no_global",
    distance: null,
    latest_global: null,
  },
};

describe("dados dos gráficos", () => {
  const rows = toChartRows(progress.task_series[0]?.points ?? [], (p) => p.assessment_id);
  it("lacuna sem valor e faixa sem ponto médio", () => {
    expect(rows.map((r) => [r.score, r.range, r.indeterminate])).toEqual([
      [10, null, false],
      [null, null, true],
      [null, [11, 13], false],
    ]);
  });
  it("média de treino só com notas pontuais", () => {
    expect(trainingAverage(rows)).toEqual({ value: 10, n: 1 });
    expect(trainingAverage([])).toBeNull();
  });
  it("texto da estimativa", () => {
    expect(scoreText({ score: null, score_range: { min: 10, max: 12 } })).toBe("10–12/20");
    expect(scoreText({ score: null, score_range: null })).toBe("indeterminada");
  });
});

describe("estados", () => {
  it("carregando, vazio e erro com texto e papel acessível", () => {
    expect(renderToStaticMarkup(<Loading />)).toMatch(/role="status".*Carregando/);
    expect(renderToStaticMarkup(<Empty title="Nada aqui." />)).toMatch(/Nada aqui\./);
    const err = renderToStaticMarkup(
      <ErrorBox
        error={{ code: "RATE_LIMIT", message: "Muitas requisições." }}
        onRetry={() => {}}
      />,
    );
    expect(err).toMatch(/role="alert"/);
    expect(err).toMatch(/Tentar de novo/);
  });
});

describe("visão geral", () => {
  it("meta sem EE global não mostra distância; aviso de estimativa", () => {
    const html = renderToStaticMarkup(<Overview progress={progress} />);
    expect(html).toMatch(/NCLC 8 \(a partir de 12\/20\)/);
    expect(html).toMatch(/a meta não pode ser aferida globalmente/);
    expect(html).not.toMatch(/Faltam/);
    expect(html).toMatch(/estimativas pedagógicas de treino/);
  });

  it("sem avaliações: estado vazio", () => {
    const empty = {
      ...progress,
      task_series: progress.task_series.map((s) => ({
        ...s,
        points: [],
        count: 0,
        scored_count: 0,
      })),
    };
    expect(renderToStaticMarkup(<Overview progress={empty} />)).toMatch(
      /Nenhuma avaliação salva ainda/,
    );
  });
});

describe("gráfico de evolução", () => {
  const rows = toChartRows(progress.task_series[0]?.points ?? [], (p) => p.assessment_id);
  it("tabela acessível com lacuna e faixa, botão para abrir cada registro", () => {
    const html = renderToStaticMarkup(
      <ProgressChart title="Tâche 1" rows={rows} onSelect={() => {}} />,
    );
    expect(html).toMatch(/indeterminada \(sem nota\)/);
    expect(html).toMatch(/11–13\/20 \(faixa\)/);
    expect(html.match(/>Abrir</g)).toHaveLength(3);
    expect(html).toMatch(/role="img"/);
  });
  it("série vazia: estado vazio", () => {
    expect(renderToStaticMarkup(<ProgressChart title="Tâche 2" rows={[]} />)).toMatch(
      /nenhuma avaliação neste filtro/,
    );
  });
});

describe("histórico", () => {
  it("vazio e com itens", () => {
    expect(renderToStaticMarkup(<HistoryList items={[]} hasMore={false} />)).toMatch(
      /Nenhuma avaliação neste filtro/,
    );
    const items = [
      {
        assessment_id: id(1),
        production_id: id(2),
        version_id: id(3),
        version_no: 2,
        task_type: 2,
        mode: "individual" as const,
        status: "partial" as const,
        score: null,
        score_range: { min: 10, max: 12 },
        cefr: "B2" as const,
        nclc: null,
        nclc_range: { min: 7, max: 8 },
        methodology_version: "1.0.0-rc.1",
        source_kind: "manual_import" as const,
        created_at: "2026-12-10T10:00:00Z",
      },
    ];
    const html = renderToStaticMarkup(
      <HistoryList
        items={items}
        hasMore
        onOpen={() => {}}
        onCompare={() => {}}
        onMore={() => {}}
      />,
    );
    expect(html).toMatch(/10–12\/20 · B2 · NCLC 7–8 \(condicional\)/);
    expect(html).toMatch(/importação manual/);
    expect(html).toMatch(/Comparar versões/);
    expect(html).toMatch(/Carregar mais/);
  });
});

describe("erros", () => {
  const data: ErrorPatternsOutput = {
    versions: "first",
    assessments: 2,
    words: 222,
    totals: { errors: 2, style: 2, per_100_words: 0.9 },
    categories: [
      {
        category_code: "verb_tense_mood",
        errors: 1,
        style: 0,
        as_secondary: 0,
        per_100_words: 0.45,
        examples: [
          {
            assessment_id: id(1),
            original: "je conseil",
            correction: "je conseille",
            explanation: "Conjugação.",
            assessed_at: "2026-12-10T10:00:00Z",
          },
        ],
      },
      {
        category_code: "lexicon",
        errors: 0,
        style: 1,
        as_secondary: 0,
        per_100_words: 0,
        examples: [],
      },
    ],
    by_month: [],
  };
  it("denominador, amostra e estilo à parte", () => {
    const html = renderToStaticMarkup(<ErrorPatternsView data={data} />);
    expect(html).toMatch(/2 avaliação\(ões\) e 222 palavras/);
    expect(html).toMatch(/Sugestões de estilo, que não contam como erro: 2/);
    expect(html).toMatch(/<del>je conseil<\/del>/);
    expect(html).toMatch(/denominador: 222/);
  });
  it("sem dados", () => {
    expect(renderToStaticMarkup(<ErrorPatternsView data={{ ...data, assessments: 0 }} />)).toMatch(
      /Ainda não há avaliações/,
    );
  });
});

describe("revisões", () => {
  const snap = (n: number, text: string) => ({
    version_id: id(n),
    version_no: n,
    parent_version_id: null,
    created_at: "2026-12-10T10:00:00Z",
    original_text: text,
    assessment: null,
  });
  it("diff com marcação acessível e alerta de metodologia", () => {
    const data: RevisionsComparison = {
      production_id: id(9),
      task_type: 2,
      versions: [],
      comparison: {
        a: snap(1, "Les marchés sont important."),
        b: snap(2, "Les marchés sont importants."),
        methodology_differs: true,
        diff: [
          { op: "equal", text: "Les marchés sont " },
          { op: "delete", text: "important." },
          { op: "insert", text: "importants." },
        ],
      },
    };
    const html = renderToStaticMarkup(<RevisionCompareView data={data} />);
    expect(html).toMatch(/<del><span class="tcf-sr-only">\[removido\] <\/span>important\.<\/del>/);
    expect(html).toMatch(/metodologias diferentes/);
    expect(html).toMatch(/Versão sem avaliação salva/);
  });
  it("uma versão só: nada a comparar", () => {
    const data: RevisionsComparison = {
      production_id: id(9),
      task_type: 1,
      versions: [],
      comparison: null,
    };
    expect(renderToStaticMarkup(<RevisionCompareView data={data} />)).toMatch(
      /nada a comparar ainda/,
    );
  });
});

describe("detalhe da avaliação", () => {
  const detail = {
    summary: {
      ...point(1, 11),
      version_id: id(5),
      task_type: 1,
      cefr: "B2",
      nclc: 7,
      nclc_range: null,
    },
    parent_version_id: null,
    input: {
      prompt_text: "Enunciado <script>alert(1)</script>",
      prompt_origin: "original_training",
      source_documents: [],
      original_text: "Je conseil les étudiants très gentils.",
      part_boundaries: null,
    },
    assessment: {
      status: "complete",
      estimate: {
        score: 11,
        range: null,
        cefr: "B2",
        nclc: 7,
        nclc_range: null,
        nclc_kind: "conditional",
        limitations: [],
      },
      compliance: { items: [], risk_a1_not_attained: "none" },
      word_counts: { original: 6, corrected: null, improved: null, original_parts: null },
      criteria: [],
      sections: [
        { id: "observations", content_md: "Observação final." },
        { id: "evaluation", content_md: "**Avaliação** <img src=x onerror=alert(1)>" },
        { id: "original", content_md: null },
      ],
      corrected: null,
      improved: null,
      errors: [
        {
          category_code: "verb_tense_mood",
          kind: "error",
          span: { start: 3, end: 10 },
          original: "conseil",
          correction: "conseille",
          explanation: "Conjugação.",
          rule_reference: null,
          secondary_tags: [],
        },
        {
          category_code: "lexicon",
          kind: "style",
          span: { start: 24, end: 36 },
          original: "très gentils",
          correction: null,
          explanation: "Estilo.",
          rule_reference: null,
          secondary_tags: [],
        },
      ],
      references: [],
      model_label: null,
    },
  } as unknown as AssessmentDetail;

  it("seções na ordem canônica, destaque só do erro efetivo e nenhum HTML injetado", () => {
    const html = renderToStaticMarkup(<AssessmentView detail={detail} />);
    const order = ["📝 Texte original", "📊 Évaluation", "📌 Observations complémentaires"].map(
      (t) => html.indexOf(t),
    );
    expect(order.every((n, i) => n > 0 && (i === 0 || n > (order[i - 1] ?? 0)))).toBe(true);
    expect(html.match(/<mark/g)).toHaveLength(1);
    expect(html).toMatch(/<mark title="Conjugação\.">conseil<\/mark>/);
    expect(html).not.toMatch(/<script>|<img/);
    expect(html).toMatch(/&lt;img src=x/);
  });
});

describe("painel", () => {
  const never = () => new Promise<never>(() => {});
  const source: DataSource = {
    getProgress: never,
    listAssessments: never,
    getAssessment: never,
    compareRevisions: never,
    getErrorPatterns: never,
  };
  it("abas acessíveis e carregamento inicial", () => {
    const html = renderToStaticMarkup(<Dashboard source={source} />);
    expect(html).toMatch(/role="tablist"/);
    expect(html.match(/role="tab"/g)).toHaveLength(4);
    expect(html).toMatch(/aria-selected="true"[^>]*>Visão geral/);
    expect(html).toMatch(/Carregando/);
  });
});

describe("exclusão (portal)", () => {
  it("só com as ações ligadas; primeira etapa pede, não exclui", () => {
    expect(
      renderToStaticMarkup(
        <DeleteActions
          assessmentId={id(1)}
          productionId={id(2)}
          handlers={{}}
          onDeleted={() => {}}
        />,
      ),
    ).toBe("");
    const html = renderToStaticMarkup(
      <DeleteActions
        assessmentId={id(1)}
        productionId={id(2)}
        handlers={{ onDeleteAssessment: async () => ({ ok: true, data: null }) }}
        onDeleted={() => {}}
      />,
    );
    expect(html).toMatch(/Excluir esta avaliação…/);
    expect(html).not.toMatch(/Excluir a produção inteira/);
    expect(html).not.toMatch(/Sim, excluir definitivamente/);
    expect(html).toMatch(/exportar seus dados/);
  });
});
