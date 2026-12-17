/**
 * Componentes React compartilhados (TRK-06; ADR-04): o widget MCP Apps e o portal usam os mesmos
 * componentes com fontes de dados diferentes. Sem chamadas de rede nem credenciais aqui.
 */
export * from "./AssessmentView.tsx";
export * from "./chart-data.ts";
export * from "./Dashboard.tsx";
export * from "./DeleteActions.tsx";
export * from "./data-source.ts";
export * from "./ErrorPatternsView.tsx";
export * from "./format.ts";
export * from "./HistoryList.tsx";
export * from "./Overview.tsx";
export * from "./ProgressChart.tsx";
export * from "./RevisionCompareView.tsx";
export * from "./states.tsx";
