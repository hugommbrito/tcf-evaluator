/**
 * Painel do Tracker (TRK-06): visão geral, evolução, histórico, erros e revisões, com o detalhe da
 * avaliação. Usado pelo widget MCP Apps e pelo portal com fontes de dados diferentes (DataSource).
 * Abas acessíveis por teclado (setas, Home, End); cada painel com carregamento, vazio e erro.
 */
import type {
  AssessmentDetail,
  AssessmentSummary,
  ErrorPatternsOutput,
  ProgressOutput,
  RevisionsComparison,
  VersionsPolicy,
} from "@tcf/schemas";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { AssessmentView } from "./AssessmentView.tsx";
import { toChartRows } from "./chart-data.ts";
import { DeleteActions, type DeleteHandlers } from "./DeleteActions.tsx";
import type { DataSource, UiError } from "./data-source.ts";
import { ErrorPatternsView } from "./ErrorPatternsView.tsx";
import { TASK_LABEL } from "./format.ts";
import { HistoryList } from "./HistoryList.tsx";
import { Overview } from "./Overview.tsx";
import { ProgressChart } from "./ProgressChart.tsx";
import { RevisionCompareView } from "./RevisionCompareView.tsx";
import { ErrorBox, Loading } from "./states.tsx";

export const TABS = [
  { id: "overview", label: "Visão geral" },
  { id: "evolution", label: "Evolução" },
  { id: "history", label: "Histórico" },
  { id: "errors", label: "Erros" },
] as const;
export type TabId = (typeof TABS)[number]["id"];

type Load<T> =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "error"; error: UiError }
  | { state: "ready"; data: T };

function useLoad<T>(
  run: () => Promise<{ ok: true; data: T } | { ok: false; error: UiError }>,
  deps: unknown[],
) {
  const [load, setLoad] = useState<Load<T>>({ state: "idle" });
  const [nonce, setNonce] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a fonte é estável; deps controla o recarregamento
  useEffect(() => {
    let alive = true;
    setLoad({ state: "loading" });
    run().then(
      (r) =>
        alive &&
        setLoad(r.ok ? { state: "ready", data: r.data } : { state: "error", error: r.error }),
      () =>
        alive &&
        setLoad({
          state: "error",
          error: { code: "TEMPORARILY_UNAVAILABLE", message: "Falha de rede." },
        }),
    );
    return () => {
      alive = false;
    };
  }, [...deps, nonce]);
  return [load, () => setNonce((n) => n + 1)] as const;
}

function Panel<T>({
  load,
  retry,
  children,
}: {
  load: Load<T>;
  retry: () => void;
  children: (data: T) => ReactNode;
}) {
  if (load.state === "error") return <ErrorBox error={load.error} onRetry={retry} />;
  if (load.state !== "ready") return <Loading />;
  return children(load.data);
}

export type DashboardProps = {
  source: DataSource;
  initialTab?: TabId;
  /** Largura dos gráficos (o widget é mais estreito que o portal). */
  chartWidth?: number;
  /** Ações de exclusão (portal); sem elas, o painel é só leitura (widget). */
  deleteHandlers?: DeleteHandlers;
};

export function Dashboard({
  source,
  initialTab = "overview",
  chartWidth = 560,
  deleteHandlers,
}: DashboardProps) {
  const [tab, setTab] = useState<TabId>(initialTab);
  const [versions, setVersions] = useState<VersionsPolicy>("first");
  const [opened, setOpened] = useState<string | null>(null);
  const [comparing, setComparing] = useState<string | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [progress, retryProgress] = useLoad<ProgressOutput>(
    () => source.getProgress({ versions }),
    [versions],
  );

  const [history, setHistory] = useState<{
    items: AssessmentSummary[];
    cursor: string | null;
    loading: boolean;
    error: UiError | null;
    started: boolean;
  }>({
    items: [],
    cursor: null,
    loading: false,
    error: null,
    started: false,
  });
  const loadHistory = useCallback(
    async (cursor: string | null) => {
      setHistory((h) => ({ ...h, loading: true, error: null, started: true }));
      const r = await source.listAssessments(cursor ? { limit: 20, cursor } : { limit: 20 });
      setHistory((h) =>
        r.ok
          ? {
              items: cursor ? [...h.items, ...r.data.items] : r.data.items,
              cursor: r.data.next_cursor,
              loading: false,
              error: null,
              started: true,
            }
          : { ...h, loading: false, error: r.error },
      );
    },
    [source],
  );
  useEffect(() => {
    if (tab === "history" && !history.started) void loadHistory(null);
  }, [tab, history.started, loadHistory]);

  const [errors, retryErrors] = useLoad<ErrorPatternsOutput>(
    () =>
      tab === "errors"
        ? source.getErrorPatterns({ versions })
        : Promise.resolve({ ok: true, data: null as never }),
    [tab === "errors", versions],
  );
  const [detail, retryDetail] = useLoad<AssessmentDetail | null>(
    () => (opened ? source.getAssessment(opened) : Promise.resolve({ ok: true, data: null })),
    [opened],
  );
  const [comparison, retryComparison] = useLoad<RevisionsComparison | null>(
    () =>
      comparing
        ? source.compareRevisions({ production_id: comparing })
        : Promise.resolve({ ok: true, data: null }),
    [comparing],
  );

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = TABS.length - 1;
    const next =
      e.key === "ArrowRight"
        ? index === last
          ? 0
          : index + 1
        : e.key === "ArrowLeft"
          ? index === 0
            ? last
            : index - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : null;
    if (next === null) return;
    e.preventDefault();
    setTab(TABS[next]?.id ?? "overview");
    tabRefs.current[next]?.focus();
  };

  if (opened) {
    return (
      <div className="tcf-dashboard">
        <button type="button" className="tcf-back" onClick={() => setOpened(null)}>
          ← Voltar
        </button>
        <Panel load={detail} retry={retryDetail}>
          {(d) =>
            d ? (
              <>
                <AssessmentView detail={d} />
                {deleteHandlers ? (
                  <DeleteActions
                    assessmentId={d.summary.assessment_id}
                    productionId={d.summary.production_id}
                    handlers={deleteHandlers}
                    onDeleted={() => {
                      setOpened(null);
                      setHistory({
                        items: [],
                        cursor: null,
                        loading: false,
                        error: null,
                        started: false,
                      });
                      retryProgress();
                    }}
                  />
                ) : null}
              </>
            ) : (
              <Loading />
            )
          }
        </Panel>
      </div>
    );
  }
  if (comparing) {
    return (
      <div className="tcf-dashboard">
        <button type="button" className="tcf-back" onClick={() => setComparing(null)}>
          ← Voltar
        </button>
        <Panel load={comparison} retry={retryComparison}>
          {(c) => (c ? <RevisionCompareView data={c} /> : <Loading />)}
        </Panel>
      </div>
    );
  }

  return (
    <div className="tcf-dashboard">
      <div className="tcf-tabs" role="tablist" aria-label="Painel de progresso">
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`tcf-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`tcf-tabpanel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            onKeyDown={(e) => onTabKey(e, i)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "evolution" || tab === "errors" ? (
        <label className="tcf-filter">
          Versões consideradas{" "}
          <select value={versions} onChange={(e) => setVersions(e.target.value as VersionsPolicy)}>
            <option value="first">Primeira avaliação de cada produção</option>
            <option value="latest">Última versão de cada produção</option>
            <option value="all">Todas as versões</option>
          </select>
        </label>
      ) : null}
      <div role="tabpanel" id={`tcf-tabpanel-${tab}`} aria-labelledby={`tcf-tab-${tab}`}>
        {tab === "overview" ? (
          <Panel load={progress} retry={retryProgress}>
            {(p) => <Overview progress={p} />}
          </Panel>
        ) : null}
        {tab === "evolution" ? (
          <Panel load={progress} retry={retryProgress}>
            {(p) => (
              <div>
                {p.task_series.map((s) => (
                  <ProgressChart
                    key={s.task_type}
                    title={`${TASK_LABEL[s.task_type]} (treino isolado)`}
                    rows={toChartRows(s.points, (x) => x.assessment_id)}
                    onSelect={setOpened}
                    width={chartWidth}
                  />
                ))}
                <ProgressChart
                  title="EE global (prova completa, série separada)"
                  rows={toChartRows(p.global_series.points, (x) => x.exam_assessment_id)}
                  threshold={p.target.threshold_score}
                  width={chartWidth}
                />
              </div>
            )}
          </Panel>
        ) : null}
        {tab === "history" ? (
          history.error && history.items.length === 0 ? (
            <ErrorBox error={history.error} onRetry={() => void loadHistory(null)} />
          ) : !history.started || (history.loading && history.items.length === 0) ? (
            <Loading />
          ) : (
            <HistoryList
              items={history.items}
              hasMore={history.cursor !== null}
              loadingMore={history.loading}
              onOpen={setOpened}
              onCompare={setComparing}
              onMore={() => void loadHistory(history.cursor)}
            />
          )
        ) : null}
        {tab === "errors" ? (
          <Panel load={errors} retry={retryErrors}>
            {(e) => (e ? <ErrorPatternsView data={e} width={chartWidth} /> : <Loading />)}
          </Panel>
        ) : null}
      </div>
    </div>
  );
}
